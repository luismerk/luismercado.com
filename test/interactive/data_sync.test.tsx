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

test("expired dashboard session displays error and hides sync controls", async () => {
  setup(vi.fn().mockResolvedValue(response({}, false, 401)));
  expect(await screen.findByRole("alert")).toHaveTextContent("Your dashboard session expired. Sign in again.");
  expect(screen.queryByRole("button", { name: "Sync APA data" })).not.toBeInTheDocument();
});

test("cancel clears authorization without making a request", async () => {
  const fetch = vi.fn().mockResolvedValue(response(snapshot));
  const user = setup(fetch);
  const dialog = await open(user, "Sync APA data");
  await user.type(dialog.getByLabelText("APA authorization token"), "synthetic-token");
  await user.click(dialog.getByRole("button", { name: "Cancel" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  const reopened = await open(user, "Sync APA data");
  expect(reopened.getByLabelText("APA authorization token")).toHaveValue("");
  expect(fetch).toHaveBeenCalledTimes(1);
});

test("team sync sends confirmed authorization and experimental statistics option", async () => {
  const fetch = vi.fn().mockResolvedValueOnce(response(snapshot)).mockResolvedValueOnce(response(snapshot));
  const user = setup(fetch);
  const dialog = await open(user, "Sync APA data");
  await user.type(dialog.getByLabelText("APA authorization token"), "synthetic-token");
  await user.click(dialog.getByRole("checkbox", { name: /Include player match statistics/ }));
  await user.click(dialog.getByRole("button", { name: "Sync now" }));
  expect(await screen.findByText("Opponent rosters: 0/0 synchronized.")).toBeVisible();
  expect(fetch).toHaveBeenLastCalledWith("/api/league-snapshot", expect.objectContaining({ method: "POST", headers: expect.objectContaining({ "X-CSRF-Token": "synthetic-csrf" }), body: JSON.stringify({ confirmed: true, temporary_token: "synthetic-token", include_player_stats: true }) }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

test("full history sync sends the correct scope and finishes empty batch", async () => {
  const fetch = vi.fn().mockResolvedValueOnce(response(snapshot)).mockResolvedValueOnce(response({ ...snapshot, history_progress: { batch: { matches: { status: "complete_batch", requests: 0 } } } }));
  const user = setup(fetch);
  const dialog = await open(user, "Sync history");
  await user.type(dialog.getByLabelText("APA authorization token"), "synthetic-token");
  await user.click(dialog.getByRole("checkbox", { name: /Full career history/ }));
  await user.click(dialog.getByRole("button", { name: "Sync now" }));
  expect(await screen.findByText("All currently eligible batches processed.")).toBeVisible();
  expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({ confirmed: true, temporary_token: "synthetic-token", history_only: true, sync_started_at: expect.any(String), full_history: true });
});

test("failed sync clears authorization and allows retry", async () => {
  const fetch = vi.fn().mockResolvedValueOnce(response(snapshot)).mockResolvedValueOnce(response({ error: "Authorization rejected" }, false, 403));
  const user = setup(fetch);
  const dialog = await open(user, "Sync APA data");
  await user.type(dialog.getByLabelText("APA authorization token"), "synthetic-token");
  await user.click(dialog.getByRole("button", { name: "Sync now" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Authorization rejected");
  await waitFor(() => expect(screen.getByRole("button", { name: "Sync APA data" })).toBeEnabled());
  const reopened = await open(user, "Sync APA data");
  expect(reopened.getByLabelText("APA authorization token")).toHaveValue("");
});

test("managed sync sends no secret and manual fallback remains selectable", async () => {
  const managedSnapshot = { ...snapshot, managed_sync_available: true };
  const fetch = vi.fn().mockResolvedValue(response(managedSnapshot));
  const user = setup(fetch);
  const dialog = await open(user, "Sync APA data");
  expect(dialog.getByLabelText("APA authorization token")).toBeDisabled();
  await user.click(dialog.getByRole("button", { name: "Sync now" }));
  expect(await screen.findByText("Opponent rosters: 0/0 synchronized.")).toBeVisible();
  expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({
    confirmed: true, managed_authorization: true, include_player_stats: false
  });
  const reopened = await open(user, "Sync APA data");
  await user.click(reopened.getByLabelText("Use automatic APA authorization"));
  await user.type(reopened.getByLabelText("APA authorization token"), "synthetic-manual");
  await user.click(reopened.getByRole("button", { name: "Sync now" }));
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(3));
  expect(JSON.parse(fetch.mock.calls[2][1].body)).toEqual({
    confirmed: true, temporary_token: "synthetic-manual", include_player_stats: false
  });
});
