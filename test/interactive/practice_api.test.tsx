import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test, vi } from "vitest";
import PracticeScreen from "../../app/javascript/apa/PracticeScreen.tsx";

const response = (body: unknown, ok = true) => ({ ok, json: async () => body });
const empty = { matches: [], practice_display_name: "Merk" };
afterEach(() => document.querySelector('meta[name="csrf-token"]')?.remove());

function setup(fetch: unknown, section: React.ComponentProps<typeof PracticeScreen>["section"] = "settings") {
  vi.stubGlobal("fetch", fetch);
  const meta = document.createElement("meta");
  meta.name = "csrf-token";
  meta.content = "synthetic-csrf";
  document.head.append(meta);
  render(<PracticeScreen section={section} />);
  return userEvent.setup();
}

test("failed initial load displays server error and reload recovers", async () => {
  const fetch = vi.fn().mockResolvedValueOnce(response({ error: "Temporary failure" }, false)).mockResolvedValueOnce(response(empty));
  const user = setup(fetch);
  expect(await screen.findByRole("alert")).toHaveTextContent("Temporary failure");
  await user.click(screen.getByRole("button", { name: "Reload saved data" }));
  expect(await screen.findByLabelText("My default player name")).toHaveValue("Merk");
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(fetch).toHaveBeenCalledTimes(2);
});

test("saving default name sends authenticated JSON and updates the form", async () => {
  const fetch = vi.fn().mockResolvedValueOnce(response(empty)).mockResolvedValueOnce(response({ practice_display_name: "New name" }));
  const user = setup(fetch);
  const name = await screen.findByLabelText("My default player name");
  const save = screen.getByRole("button", { name: "Save default name" });
  expect(save).toBeDisabled();
  await user.clear(name);
  await user.type(name, "New name");
  await user.click(save);
  await waitFor(() => expect(save).toBeDisabled());
  expect(fetch).toHaveBeenLastCalledWith("/api/practice-preference", expect.objectContaining({
    method: "PATCH", credentials: "same-origin", headers: expect.objectContaining({ "X-CSRF-Token": "synthetic-csrf", "Content-Type": "application/json" }),
    body: JSON.stringify({ practice_display_name: "New name" })
  }));
  expect(name).toHaveValue("New name");
});

test("failed preference save preserves input and permits retry", async () => {
  const fetch = vi.fn().mockResolvedValueOnce(response(empty)).mockResolvedValueOnce(response({ error: "Save rejected" }, false)).mockResolvedValueOnce(response({ practice_display_name: "New name" }));
  const user = setup(fetch);
  const name = await screen.findByLabelText("My default player name");
  await user.clear(name);
  await user.type(name, "New name");
  const save = screen.getByRole("button", { name: "Save default name" });
  await user.click(save);
  expect(await screen.findByRole("alert")).toHaveTextContent("Save rejected");
  expect(name).toHaveValue("New name");
  expect(save).toBeEnabled();
  await user.click(save);
  await waitFor(() => expect(save).toBeDisabled());
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("creating a practice match sends the form payload and opens saved match", async () => {
  const match = { id: 42, revision: 1, player_name: "Me", opponent_name: "Alex", played_on: "2026-12-25", game_type: "eight_ball", race_unit: "racks", player_race_to: null, opponent_race_to: null, games: [], scores: { player: 0, opponent: 0 }, points: { player: 0, opponent: 0 }, track_scratches: true, innings: 0, player_defensive_shots: 0, opponent_defensive_shots: 0, player_scratches: 0, opponent_scratches: 0, point_order: "", can_choose_breaker: true, game_started: false };
  const fetch = vi.fn().mockResolvedValueOnce(response(empty)).mockResolvedValueOnce(response({ match }));
  const user = setup(fetch, "play");
  await user.type(await screen.findByLabelText("Player 2", { exact: true }), "Alex");
  await user.click(screen.getByRole("button", { name: "Start match" }));
  expect(await screen.findByRole("heading", { name: "Merk vs Alex" })).toBeVisible();
  const [path, options] = fetch.mock.calls[1];
  expect(path).toBe("/api/practice-matches");
  expect(options.method).toBe("POST");
  expect(options.headers["X-CSRF-Token"]).toBe("synthetic-csrf");
  expect(JSON.parse(options.body)).toMatchObject({ player_name: "Me", opponent_name: "Alex", game_type: "eight_ball", player_race_to: null });
});
