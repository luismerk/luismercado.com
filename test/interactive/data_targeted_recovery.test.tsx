import { render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import DataManagementScreen from "../../app/javascript/apa/DataManagementScreen.tsx";

const snapshot = { teams: [], sync_available: true, history_progress: {} };
const response = (body: unknown, ok = true, status = 200) => ({ ok, status, json: async () => body });
// jsdom does not implement the native dialog methods used by this screen.
const dialogPrototype = HTMLDialogElement.prototype;
const originalMethods = Object.fromEntries(["showModal", "close"].map(name => [name, Object.getOwnPropertyDescriptor(dialogPrototype, name)]));
beforeEach(() => {
  if (!dialogPrototype.showModal) Object.defineProperty(dialogPrototype, "showModal", { configurable: true, value() { this.setAttribute("open", ""); } });
  if (!dialogPrototype.close) Object.defineProperty(dialogPrototype, "close", { configurable: true, value() { this.removeAttribute("open"); } });
});
afterEach(() => {
  document.querySelector('meta[name="csrf-token"]')?.remove();
  for (const [name, descriptor] of Object.entries(originalMethods)) {
    if (descriptor) Object.defineProperty(dialogPrototype, name, descriptor);
    else Reflect.deleteProperty(dialogPrototype, name);
  }
});
function setup(fetch: ReturnType<typeof vi.fn>, diagnostics = false) {
  vi.stubGlobal("fetch", fetch);
  const meta = document.createElement("meta");
  meta.name = "csrf-token";
  meta.content = "synthetic-csrf";
  document.head.append(meta);
  render(<MemoryRouter><DataManagementScreen diagnostics={diagnostics} /></MemoryRouter>);
  return userEvent.setup();
}
async function open(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(await screen.findByRole("button", { name }));
  return within(screen.getByRole("dialog"));
}


const partial = { id: 42, home: "Own", away: "Rival", session: "Winter", imported_positions: 3 };
const unresolved = { id: 43, home: "Other", away: "Rival", session: "Winter", failure: "authorization_expired" };
const diagnostic = { ...snapshot, data_coverage: { imported_matches: 3, eligible_matches: 5, missing_schedules: [], partial_matches: 1, partial_details: [partial], pending_matches: 1, unresolved_matches: [unresolved], sessions: [] } };
const batch = (matches: Record<string, unknown> | undefined, remaining = 1) => ({ ...diagnostic, data_coverage: { ...diagnostic.data_coverage, partial_matches: remaining }, history_progress: { batch: matches === undefined ? {} : { matches: { status: "complete_batch", requests: 0, ...matches } } } });
function mock(...results: unknown[]) {
  return vi.fn().mockImplementation((url, options) => {
    if (url !== "/api/league-snapshot") return Promise.resolve(response({}));
    if (options?.method !== "POST") return Promise.resolve(response(diagnostic));
    return Promise.resolve(response(results.shift() || diagnostic));
  });
}
async function launch(fetch: ReturnType<typeof vi.fn>, action: string, summary?: string) {
  const user = setup(fetch, true);
  await screen.findByRole("heading", { name: "Data coverage" });
  if (summary) await user.click(screen.getByText(summary, { exact: true }));
  const dialog = await open(user, action);
  await user.type(dialog.getByLabelText("APA authorization token"), "synthetic-token");
  await user.click(dialog.getByRole("button", { name: "Sync now" }));
  return user;
}
const posts = (fetch: ReturnType<typeof vi.fn>) => fetch.mock.calls.filter(([url, opts]) => url === "/api/league-snapshot" && opts?.method === "POST");
const payload = (fetch: ReturnType<typeof vi.fn>) => JSON.parse(posts(fetch)[0][1].body);

test.each([
  [{ imported_matches: 1, recovered_positions: 2 }, "Selected match processed: 2 new positions."],
  [{ failures: 1 }, "Selected match failed. See unresolved matches for the reason."],
  [{ deferred_matches: 1 }, "Selected match has no finalized scores available."],
  [{}, "Selected match was not imported; it may already be resolved or the request was interrupted."]
])("targeted retry reports outcome %j", async (result, message) => {
  const fetch = mock(batch(result));
  await launch(fetch, "Retry match", "Unresolved matches (1)");
  expect(await screen.findByText(message)).toBeVisible();
  expect(payload(fetch)).toEqual({ confirmed: true, temporary_token: "synthetic-token", history_only: true, match_external_id: "43" });
  expect(posts(fetch)).toHaveLength(1);
});

test("partial match recovery targets exact match rather than entire history", async () => {
  const fetch = mock(batch({ imported_matches: 1, recovered_positions: 1 }));
  await launch(fetch, "Recover missing positions", "Partial score imports (1)");
  expect(await screen.findByText("Selected match processed: 1 new positions.")).toBeVisible();
  expect(payload(fetch).match_external_id).toBe("42");
});

test("retry unresolved sends stable retry timestamp across batches", async () => {
  const started = "2026-12-30T12:00:00.123456Z";
  const fetch = mock({ ...batch({ status: "complete_batch", requests: 1 }), retry_started_at: started }, batch({ status: "complete_batch", requests: 0 }));
  await launch(fetch, "Retry unresolved scores");
  expect(await screen.findByText("All currently eligible batches processed.", {}, { timeout: 3000 })).toBeVisible();
  expect(payload(fetch)).toEqual({ confirmed: true, temporary_token: "synthetic-token", history_only: true, retry_unresolved: true });
  expect(JSON.parse(posts(fetch)[1][1].body)).toEqual({ confirmed: true, temporary_token: "synthetic-token", history_only: true, retry_started_at: started });
});

test("partial recovery reports empty pass", async () => {
  const fetch = mock(batch({ status: "complete_batch", requests: 0 }));
  await launch(fetch, "Recover all partial imports", "Partial score imports (1)");
  expect(await screen.findByText(/0 attempted · 0 positions recovered · 0 failed · 1 partial matches remaining. Recovery pass complete/)).toBeVisible();
  expect(payload(fetch)).toEqual({ confirmed: true, temporary_token: "synthetic-token", history_only: true, retry_unresolved: true, partial_only: true });
});

test("partial recovery accumulates progress across batches", async () => {
  const fetch = mock(batch({ status: "complete_batch", requests: 2, recovered_positions: 3, failures: 1 }), batch({ status: "complete_batch", requests: 1, recovered_positions: 2 }, 0), batch({ status: "complete_batch", requests: 0 }, 0));
  await launch(fetch, "Recover all partial imports", "Partial score imports (1)");
  expect(await screen.findByText(/3 attempted · 5 positions recovered · 1 failed · 0 partial matches remaining. Recovery pass complete/, {}, { timeout: 4000 })).toBeVisible();
  expect(posts(fetch)).toHaveLength(3);
});

test.each([{ status: "interrupted", requests: 1 }, undefined])("partial recovery interruption retains progress %j", async result => {
  const fetch = mock(batch(result));
  await launch(fetch, "Recover all partial imports", "Partial score imports (1)");
  expect(await screen.findByText(/Interrupted; resume with fresh authorization/)).toBeVisible();
  expect(posts(fetch)).toHaveLength(1);
});

test("fill roster gaps uses team synchronization payload", async () => {
  const fetch = mock(diagnostic);
  await launch(fetch, "Fill roster gaps");
  expect(await screen.findByText("Opponent rosters: 0/0 synchronized.")).toBeVisible();
  expect(payload(fetch)).toEqual({ confirmed: true, temporary_token: "synthetic-token", include_player_stats: false });
});

test("fill history gaps uses routine history scope", async () => {
  const fetch = mock(batch({ status: "complete_batch", requests: 0 }));
  await launch(fetch, "Fill history gaps");
  expect(await screen.findByText("All currently eligible batches processed.")).toBeVisible();
  expect(payload(fetch)).toEqual({ confirmed: true, temporary_token: "synthetic-token", history_only: true });
});

test.each([
  ["Retry unresolved scores", null, "Retry unresolved matches"],
  ["Recover all partial imports", "Partial score imports (1)", "Recover partial imports"],
  ["Retry match", "Unresolved matches (1)", "Retry Other vs Rival"],
  ["Recover missing positions", "Partial score imports (1)", "Retry Own vs Rival"]
])("recovery dialog %s excludes unrelated scope options", async (action, summary, title) => {
  const fetch = mock();
  const user = setup(fetch, true);
  await screen.findByRole("heading", { name: "Data coverage" });
  if (summary) await user.click(screen.getByText(summary, { exact: true }));
  const dialog = await open(user, action);
  expect(dialog.getByRole("heading", { name: title })).toBeVisible();
  expect(dialog.queryByRole("checkbox")).not.toBeInTheDocument();
  await user.click(dialog.getByRole("button", { name: "Cancel" }));
  expect(posts(fetch)).toHaveLength(0);
});

test("cancel targeted retry then routine sync clears target scope", async () => {
  const fetch = mock(batch({ status: "complete_batch", requests: 0 }));
  const user = setup(fetch, true);
  await screen.findByRole("heading", { name: "Data coverage" });
  await user.click(screen.getByText("Unresolved matches (1)", { exact: true }));
  const dialog = await open(user, "Retry match");
  await user.click(dialog.getByRole("button", { name: "Cancel" }));
  const next = await open(user, "Fill history gaps");
  await user.type(next.getByLabelText("APA authorization token"), "synthetic-token");
  await user.click(next.getByRole("button", { name: "Sync now" }));
  await screen.findByText("All currently eligible batches processed.");
  expect(payload(fetch)).not.toHaveProperty("match_external_id");
});

test("partial recovery disabled when no gaps remain", async () => {
  const fetch = mock(batch({ status: "complete_batch", requests: 0 }, 0));
  const user = await launch(fetch, "Recover all partial imports", "Partial score imports (1)");
  await screen.findByText(/Recovery pass complete/);
  const summary = screen.getByText("Partial score imports (0)", { exact: true });
  if (!summary.closest("details")!.open) await user.click(summary);
  expect(screen.getByRole("button", { name: "Recover all partial imports" })).toBeDisabled();
});

test("recovery authorization rejection allows fresh retry", async () => {
  const fetch = mock();
  fetch.mockImplementation((url, opts) => Promise.resolve(url !== "/api/league-snapshot" ? response({}) : opts?.method === "POST" ? response({ error: "Authorization rejected" }, false, 403) : response(diagnostic)));
  const user = await launch(fetch, "Retry unresolved scores");
  expect(await screen.findByText("Authorization rejected")).toBeVisible();
  await waitFor(() => expect(screen.getByRole("button", { name: "Retry unresolved scores" })).toBeEnabled());
  const dialog = await open(user, "Retry unresolved scores");
  expect(dialog.getByLabelText("APA authorization token")).toHaveValue("");
});

test("recovery controls disabled while a targeted request is pending", async () => {
  let resolve!: (value: unknown) => void;
  const fetch = vi.fn().mockImplementation((url, opts) => url !== "/api/league-snapshot" ? Promise.resolve(response({})) : opts?.method === "POST" ? new Promise(r => { resolve = r; }) : Promise.resolve(response(diagnostic)));
  await launch(fetch, "Retry match", "Unresolved matches (1)");
  expect(screen.getByRole("button", { name: "Fill roster gaps" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Retry unresolved scores" })).toBeDisabled();
  resolve(response(batch({ imported_matches: 1 })));
  await screen.findByText("Selected match processed: 0 new positions.");
  expect(screen.getByRole("button", { name: "Fill roster gaps" })).toBeEnabled();
});
