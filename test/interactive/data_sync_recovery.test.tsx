import { render, screen, within } from "@testing-library/react";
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
function setup(fetch: ReturnType<typeof vi.fn>) {
  vi.stubGlobal("fetch", fetch);
  const meta = document.createElement("meta");
  meta.name = "csrf-token";
  meta.content = "synthetic-csrf";
  document.head.append(meta);
  render(<MemoryRouter><DataManagementScreen /></MemoryRouter>);
  return userEvent.setup();
}
async function open(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(await screen.findByRole("button", { name }));
  return within(screen.getByRole("dialog"));
}

const batch = (stages: unknown, extra = {}) => ({ ...snapshot, history_progress: { ...extra, batch: stages } });
const complete = (requests = 0, extra = {}) => ({ status: "complete_batch", requests, ...extra });
async function start(fetch: ReturnType<typeof vi.fn>, name = "Sync history") {
  const user = setup(fetch);
  const dialog = await open(user, name);
  await user.type(dialog.getByLabelText("APA authorization token"), "synthetic-token");
  await user.click(dialog.getByRole("button", { name: "Sync now" }));
  return user;
}
const mock = (...results: unknown[]) => {
  const fetch = vi.fn().mockResolvedValueOnce(response(snapshot));
  results.forEach(result => fetch.mockResolvedValueOnce(response(result)));
  return fetch;
};

test("routine history sync omits full career flag", async () => {
  const fetch = mock(batch({ matches: complete() }));
  await start(fetch);
  expect(await screen.findByText("All currently eligible batches processed.")).toBeVisible();
  expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({ confirmed: true, temporary_token: "synthetic-token", history_only: true });
});

test("missing batch reports interrupted import", async () => {
  const fetch = mock(snapshot);
  await start(fetch);
  expect(await screen.findByText("Import interrupted. Resume with Sync history.")).toBeVisible();
  expect(fetch).toHaveBeenCalledTimes(2);
});

test("empty batch with unresolved failures reports retry requirement", async () => {
  const fetch = mock(batch({ matches: complete() }, { failed_matches: 2 }));
  await start(fetch);
  expect(await screen.findByText("Eligible batches processed. Failed matches remain; retry in a later sync.")).toBeVisible();
});

test("interrupted match stage without progress stops", async () => {
  const fetch = mock(batch({ matches: { status: "interrupted", requests: 1 } }));
  await start(fetch);
  expect(await screen.findByText("Some historical data could not be retrieved. Available results retained; resume with Sync history.")).toBeVisible();
  expect(fetch).toHaveBeenCalledTimes(2);
});

test.each(["authorization_expired", "rate_limit", "batch_time_budget"])("discovery interruption %s reports reason", async reason => {
  const fetch = mock(batch({ discovery: { status: "interrupted", requests: 1, interruption: { reason } } }));
  await start(fetch);
  expect(await screen.findByText("Discovery interrupted: " + reason.replaceAll("_", " ") + ". Available results retained.")).toBeVisible();
});

test("history continues after successful nonempty batch", async () => {
  const fetch = mock(batch({ matches: complete(2, { imported_matches: 1 }) }), batch({ matches: complete() }));
  await start(fetch);
  expect(await screen.findByText("Processed 1 batches. Continuing…")).toBeVisible();
  expect(await screen.findByText("All currently eligible batches processed.", {}, { timeout: 3000 })).toBeVisible();
  expect(fetch).toHaveBeenCalledTimes(3);
  expect(fetch.mock.calls[2][1].body).toBe(fetch.mock.calls[1][1].body);
});

test.each([
  { schedules: complete(1, { imported_teams: 1 }) },
  { matches: complete(1, { deferred_matches: 1 }) },
  { matches: complete(1, { failures: 1 }) }
])("interrupted discovery continues when downstream progress exists: %j", async downstream => {
  const fetch = mock(batch({ discovery: { status: "interrupted", requests: 1 }, ...downstream }), batch({ matches: complete() }));
  await start(fetch);
  expect(await screen.findByText("Processed 1 batches. Some discovery or import requests were interrupted; continuing available work…")).toBeVisible();
  expect(await screen.findByText("All currently eligible batches processed.", {}, { timeout: 3000 })).toBeVisible();
});

test.each([
  { imported_sessions: 1 },
  { division_recovery: { imported_teams: 1 } }
])("time budget interruption retains discovery progress: %j", async progress => {
  const fetch = mock(batch({ discovery: { status: "interrupted", requests: 1, interruption: { reason: "batch_time_budget" }, ...progress } }), batch({ matches: complete() }));
  await start(fetch);
  expect(await screen.findByText("All currently eligible batches processed.", {}, { timeout: 3000 })).toBeVisible();
  expect(fetch).toHaveBeenCalledTimes(3);
});

test("stop history retains imported records and prevents another batch", async () => {
  let resolve!: (value: unknown) => void;
  const fetch = vi.fn().mockResolvedValueOnce(response(snapshot)).mockImplementationOnce(() => new Promise(r => { resolve = r; }));
  const user = await start(fetch);
  await user.click(screen.getByRole("button", { name: "Stop after current batch" }));
  expect(screen.getByText("Pausing after current batch…")).toBeVisible();
  resolve(response(batch({ matches: complete(1, { imported_matches: 1 }) })));
  expect(await screen.findByText("Paused. Imported records retained.")).toBeVisible();
  expect(fetch).toHaveBeenCalledTimes(2);
});

const team = (ready = false): {external_id: string; in_latest_sync: boolean; schedule: {matches: {starts_at: string; home: {external_id: string; name: string}; away: {external_id: string; name: string}; status?: string; scored?: boolean}[]}; opponent_rosters: Record<string, {players: {name: string}[]}>} => ({ external_id: "1", in_latest_sync: true, schedule: { matches: [{ starts_at: "2099-01-01T00:00:00Z", home: { external_id: "1", name: "Own" }, away: { external_id: "2", name: "Rival" } }] }, opponent_rosters: ready ? { "2": { players: [{ name: "Synthetic" }] } } : {} });
const rosterSnapshot = (ready: boolean) => ({ ...snapshot, teams: [team(ready)] });

test("team sync repeats until missing roster becomes available", async () => {
  const fetch = mock(rosterSnapshot(false), rosterSnapshot(true));
  await start(fetch, "Sync APA data");
  expect(await screen.findByText("Opponent rosters: 0/1 synchronized.")).toBeVisible();
  expect(await screen.findByText("Opponent rosters: 1/1 synchronized.", {}, { timeout: 3000 })).toBeVisible();
  expect(fetch).toHaveBeenCalledTimes(3);
});

test("team sync stops after repeated stalled roster batches", async () => {
  const fetch = mock(rosterSnapshot(false), rosterSnapshot(false), rosterSnapshot(false));
  await start(fetch, "Sync APA data");
  expect(await screen.findByText(/Remaining rosters unavailable or batch limit reached/, {}, { timeout: 4000 })).toBeVisible();
  expect(fetch).toHaveBeenCalledTimes(4);
});

test("team sync ignores archived team schedules", async () => {
  const fetch = mock({ ...snapshot, teams: [{ ...team(), in_latest_sync: false }] });
  await start(fetch, "Sync APA data");
  expect(await screen.findByText("Opponent rosters: 0/0 synchronized.")).toBeVisible();
});

test("team sync ignores bye, completed, scored and past fixtures", async () => {
  const t = team();
  const m = t.schedule.matches[0];
  t.schedule.matches = [{ ...m, away: { external_id: "3", name: "Bye" } }, { ...m, status: "COMPLETED" }, { ...m, scored: true }, { ...m, starts_at: "2000-01-01" }];
  const fetch = mock({ ...snapshot, teams: [t] });
  await start(fetch, "Sync APA data");
  expect(await screen.findByText("Opponent rosters: 0/0 synchronized.")).toBeVisible();
});

test("team sync deduplicates repeated upcoming opponent", async () => {
  const t = team(true);
  t.schedule.matches.push({ ...t.schedule.matches[0] });
  const fetch = mock({ ...snapshot, teams: [t] });
  await start(fetch, "Sync APA data");
  expect(await screen.findByText("Opponent rosters: 1/1 synchronized.")).toBeVisible();
});

test("stop team sync retains synchronized rosters", async () => {
  let resolve!: (value: unknown) => void;
  const fetch = vi.fn().mockResolvedValueOnce(response(snapshot)).mockImplementationOnce(() => new Promise(r => { resolve = r; }));
  const user = await start(fetch, "Sync APA data");
  await user.click(screen.getByRole("button", { name: "Stop after current batch" }));
  resolve(response(rosterSnapshot(false)));
  expect(await screen.findByText("Paused. Synchronized opponent rosters retained.")).toBeVisible();
  expect(fetch).toHaveBeenCalledTimes(2);
});

test("history continuation reuses the server timestamp", async () => {
  const started = "2026-12-30T12:00:00.123456Z";
  const fetch = mock({ ...batch({ matches: complete(1) }), sync_started_at: started }, batch({ matches: complete() }));
  await start(fetch);
  expect(await screen.findByText("All currently eligible batches processed.")).toBeVisible();
  expect(JSON.parse(fetch.mock.calls[1][1].body)).not.toHaveProperty("sync_started_at");
  expect(JSON.parse(fetch.mock.calls[2][1].body).sync_started_at).toBe(started);
});

test("managed history continuations use the server timestamp without sending a token", async () => {
  const started = "2026-12-30T12:00:00.123456Z";
  const managed = { ...snapshot, managed_sync_available: true };
  const fetch = vi.fn()
    .mockResolvedValueOnce(response(managed))
    .mockResolvedValueOnce(response({ ...batch({ matches: complete(1) }), managed_sync_available: true, sync_started_at: started }))
    .mockResolvedValueOnce(response({ ...batch({ matches: complete() }), managed_sync_available: true }));
  const user = setup(fetch);
  const dialog = await open(user, "Sync history");
  expect(dialog.getByLabelText("APA authorization token")).toBeDisabled();
  await user.click(dialog.getByRole("button", { name: "Sync now" }));
  expect(await screen.findByText("All currently eligible batches processed.")).toBeVisible();
  expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({
    confirmed: true, managed_authorization: true, history_only: true
  });
  expect(JSON.parse(fetch.mock.calls[2][1].body)).toEqual({
    confirmed: true, managed_authorization: true, history_only: true, sync_started_at: started
  });
});
