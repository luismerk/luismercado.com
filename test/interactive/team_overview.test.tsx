import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, test, vi } from "vitest";
import TeamScreen from "../../app/javascript/apa/TeamScreen.tsx";

const team = { external_id: "12", name: "Test Team", in_latest_sync: true,
  players: [{ external_id: "1", alias_external_id: "101", name: "Player One", skill_level: 3 }, { external_id: "2", name: "Player Two", skill_level: 5 }, { external_id: "3", name: "New Player", skill_level: null }],
  player_statistics: { players: [{ external_id: "1", matches_played: 4, matches_won: 3 }, { external_id: "2", matches_played: 1, matches_won: 2 }] },
  schedule: { matches: [{ status: "COMPLETED", scored: true, home: { external_id: "12" }, away: { external_id: "14", name: "Opponent" }, scores: { home: 8, away: 5 } }] }
};
const snapshot = { teams: [team, { external_id: "13", name: "Empty Team", players: [] }], history_evidence: { group: { scores: [
  { external_id: "50", alias_external_id: "101", team_external_id: "12", won: true, points: 3, starts_at: "2026-01-02" },
  { external_id: "51", alias_external_id: "101", team_external_id: "12", won: false, points: 1, starts_at: "2026-01-01" },
  { external_id: "52", alias_external_id: "101", team_external_id: "13", won: true, points: 3 }
] } } };
afterEach(() => sessionStorage.clear());
function setup(body: unknown = snapshot, status = 200) {
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: status === 200, status, json: async () => body })));
  render(<MemoryRouter><TeamScreen /></MemoryRouter>);
  return userEvent.setup();
}
test("team overview separates confirmed scores and roster skill summary", async () => {
  setup();
  expect(await screen.findByRole("heading", { name: "Test Team" })).toBeVisible();
  expect(screen.getByText("1–0–0")).toBeVisible();
  expect(screen.getByText("8.0")).toBeVisible();
  expect(screen.getByText("4.0")).toBeVisible();
  expect(screen.getByText("3–5")).toBeVisible();
  expect(screen.getByLabelText("Unknown skill level")).toBeVisible();
});
test("roster contributions distinguish imported results from APA counts", async () => {
  setup();
  const link = await screen.findByRole("link", { name: "Player One" });
  expect(link).toHaveAttribute("href", "/players/101");
  const card = within(link.closest("article")!);
  expect(card.getByText("3 wins / 4 played")).toBeVisible();
  expect(card.getByText("75%")).toBeVisible();
  expect(card.getByText("1–1")).toBeVisible();
  expect(card.getByText("2.0")).toBeVisible();
  expect(card.getByText("W")).toBeVisible();
  expect(card.getByText("L")).toBeVisible();
  expect(within(screen.getByText("Player Two").closest("article")!).getByText("Statistics unavailable")).toBeVisible();
});
test("selecting empty team updates heading and persists choice", async () => {
  const user = setup();
  await screen.findByRole("heading", { name: "Test Team" });
  await user.selectOptions(screen.getByLabelText("Team"), "13");
  expect(screen.getByRole("heading", { name: "Empty Team" })).toBeVisible();
  expect(screen.getByText("No roster players available.")).toBeVisible();
  expect(sessionStorage.getItem("apa.selectedTeam")).toBe("13");
});
test("empty snapshot displays no teams", async () => {
  setup({ teams: [] });
  expect(await screen.findByText("No teams available yet.")).toBeVisible();
});
test("expired session and generic API failures show appropriate errors", async () => {
  setup({}, 401);
  expect(await screen.findByRole("alert")).toHaveTextContent("Your dashboard session expired. Sign in again.");
});
test("server error message is preserved", async () => {
  setup({ error: "Temporary failure" }, 503);
  expect(await screen.findByRole("alert")).toHaveTextContent("Temporary failure");
});
