import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, test, vi } from "vitest";
import { TeamLineups } from "../../app/javascript/apa/LineupsScreen.tsx";

const team = { external_id: "12", name: "Own", players: Array.from({ length: 6 }, (_, i) => ({ name: "Player " + (i + 1), skill_level: 3, external_id: String(i + 1) })) };
const match = { external_id: "99", home: { external_id: "12", name: "Own" }, away: { external_id: "13", name: "Rival" } };
const empty = { availability: {}, required_player_ids: [], lineup_player_ids: [] };
const response = (body: unknown, ok = true, status = 200) => ({ ok, status, json: async () => body });
afterEach(() => document.querySelector('meta[name="csrf-token"]')?.remove());

function setup(fetch: unknown) {
  vi.stubGlobal("fetch", fetch);
  const meta = document.createElement("meta");
  meta.name = "csrf-token";
  meta.content = "synthetic-csrf";
  document.head.append(meta);
  render(<MemoryRouter><TeamLineups team={team} match={match} teams={[team]} normalizedHistory={{}} /></MemoryRouter>);
  return userEvent.setup();
}
const player = (name: string) => within(screen.getByRole("group", { name }));
const saveButton = () => screen.getByRole("button", { name: "Save current plan" });

test("restores saved availability, required players and selected lineup", async () => {
  const fetch = vi.fn().mockResolvedValue(response({ availability: { "6": "unavailable" }, required_player_ids: ["1"], lineup_player_ids: ["1", "2", "3", "4", "5"] }));
  const user = setup(fetch);
  await screen.findByText(/5 eligible · 1 legal lineups · Lineup selected/);
  expect(player("Player 6").getByRole("checkbox", { name: "Available" })).not.toBeChecked();
  expect(player("Player 1").getByRole("checkbox", { name: "Must play" })).toBeChecked();
  await user.click(screen.getByRole("button", { name: "Continue to matchup strategy" }));
  expect(screen.getByRole("button", { name: "Selected" })).toHaveAttribute("aria-pressed", "true");
});

test("must-play changes combinations and marking absent clears requirement", async () => {
  const user = setup(vi.fn().mockResolvedValue(response(empty)));
  await screen.findByText(/6 eligible · 6 legal lineups/);
  const first = player("Player 1");
  await user.click(first.getByRole("checkbox", { name: "Must play" }));
  expect(screen.getByText(/6 eligible · 5 legal lineups/)).toBeInTheDocument();
  await user.click(first.getByRole("checkbox", { name: "Available" }));
  expect(first.getByRole("checkbox", { name: "Must play" })).not.toBeChecked();
  expect(first.getByRole("checkbox", { name: "Must play" })).toBeDisabled();
  await user.click(screen.getByRole("button", { name: "Reset availability" }));
  expect(screen.getByText(/6 eligible · 6 legal lineups/)).toBeInTheDocument();
});

test("saves selected lineup and availability with CSRF protection", async () => {
  const fetch = vi.fn().mockResolvedValueOnce(response(empty)).mockResolvedValueOnce(response({}));
  const user = setup(fetch);
  await screen.findByText(/6 eligible · 6 legal lineups/);
  await user.click(player("Player 6").getByRole("checkbox", { name: "Available" }));
  await user.click(player("Player 1").getByRole("checkbox", { name: "Must play" }));
  await user.click(screen.getByRole("button", { name: "Continue to matchup strategy" }));
  await user.click(screen.getByRole("button", { name: "Select" }));
  await user.click(saveButton());
  expect(await screen.findAllByText("Match plan saved.")).not.toHaveLength(0);
  const [path, options] = fetch.mock.calls[1];
  expect(path).toBe("/api/teams/12/matches/99/plan");
  expect(options).toMatchObject({ method: "PUT", credentials: "same-origin", headers: { "X-CSRF-Token": "synthetic-csrf" } });
  expect(JSON.parse(options.body)).toEqual({ availability: { "1": "available", "2": "available", "3": "available", "4": "available", "5": "available", "6": "unavailable" }, required_player_ids: ["1"], lineup_player_ids: ["1", "2", "3", "4", "5"] });
});

test("save failure retains availability and permits retry", async () => {
  const fetch = vi.fn().mockResolvedValueOnce(response(empty)).mockResolvedValueOnce(response({ error: "Plan rejected" }, false, 422)).mockResolvedValueOnce(response({}));
  const user = setup(fetch);
  await screen.findByText(/6 eligible · 6 legal lineups/);
  await user.click(player("Player 6").getByRole("checkbox", { name: "Available" }));
  await user.click(saveButton());
  expect(await screen.findAllByText("Plan rejected")).not.toHaveLength(0);
  expect(player("Player 6").getByRole("checkbox", { name: "Available" })).not.toBeChecked();
  await user.click(saveButton());
  expect(await screen.findAllByText("Match plan saved.")).not.toHaveLength(0);
  expect(fetch.mock.calls[1][1].body).toBe(fetch.mock.calls[2][1].body);
});

test("expired session blocks editing and displays authentication error", async () => {
  setup(vi.fn().mockResolvedValue(response({}, false, 401)));
  expect(await screen.findByRole("status")).toHaveTextContent(/Loading match plan|Your session expired/);
  expect(await screen.findByText("Your session expired. Sign in again.")).toBeVisible();
  expect(screen.queryByRole("button", { name: "Save current plan" })).not.toBeInTheDocument();
});
