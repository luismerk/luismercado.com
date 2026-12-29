import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, test, vi } from "vitest";
import StatsScreen from "../../app/javascript/apa/StatsScreen.tsx";

const players = [{ external_id: "1", alias_external_id: "101", name: "Alex", skill_level: 3, matches_played: 4, matches_won: 3 }, { external_id: "2", name: "Blake", skill_level: 5, matches_played: 8, matches_won: 4 }];
const team = { external_id: "12", name: "Test Team", in_latest_sync: true, last_seen_at: "2026-01-01", players, player_statistics: { synced_at: "2025-12-01", players }, schedule: { matches: [{ external_id: "20", home: { external_id: "12" }, away: { external_id: "13", name: "Other Team" }, status: "COMPLETED", scored: true, scores: { home: 8, away: 5 } }] } };
const snapshot = { teams: [team, { external_id: "14", name: "Archived Team", last_seen_at: "2025-01-01", players: [] }], history_evidence: { group: { scores: [{ external_id: "50", team_external_id: "12", alias_external_id: "101", match_external_id: "20", skill_level: 3, won: true, points: 3 }] } } };
const identityKey = "apa.stats.player.test@example.test";
afterEach(() => { localStorage.clear(); sessionStorage.clear(); });
function setup(body: unknown = snapshot, status = 200) {
  vi.stubGlobal("fetch", vi.fn(async (path: string) => ({ ok: path === "/api/history-teams" || status === 200, status, json: async () => path === "/api/history-teams" ? { teams: [] } : body })));
  render(<MemoryRouter><StatsScreen email="test@example.test" /></MemoryRouter>);
  return userEvent.setup();
}
test("confirmed personal appearances are marked and identity is persisted", async () => {
  const user = setup();
  await screen.findByRole("heading", { name: "Session performance" });
  expect(screen.queryByText("✓ Played")).not.toBeInTheDocument();
  await user.selectOptions(screen.getByLabelText("Your APA player"), "101");
  expect(screen.getByText("✓ Played")).toBeVisible();
  expect(localStorage.getItem(identityKey)).toBe("101");
  await user.selectOptions(screen.getByLabelText("Your APA player"), "");
  expect(screen.queryByText("✓ Played")).not.toBeInTheDocument();
});
test("saved identity is restored on load", async () => {
  localStorage.setItem(identityKey, "101");
  setup();
  expect(await screen.findByText("✓ Played")).toBeVisible();
});
test("official roster statistics can be expanded and sorted", async () => {
  const user = setup();
  await screen.findByRole("heading", { name: "Session performance" });
  await user.click(screen.getByText("Official APA roster statistics"));
  const official = within(screen.getByText("Official APA roster statistics").closest("details")!);
  expect(official.getByText(/Statistics may not reflect recent roster changes/)).toBeVisible();
  expect(official.getAllByRole("rowheader").map(row => row.textContent)).toEqual(["Alex", "Blake"]);
  await user.selectOptions(official.getByLabelText("Sort players"), "played");
  expect(official.getAllByRole("rowheader").map(row => row.textContent)).toEqual(["Blake", "Alex"]);
});
test("switching to archived team clears current scoring evidence", async () => {
  const user = setup();
  await screen.findByRole("heading", { name: "Session performance" });
  await user.selectOptions(screen.getByLabelText("Team", { selector: "#stats-team" }), "14");
  expect(screen.getByText(/Archived team · Last updated/)).toBeVisible();
  expect(screen.getByText("No confirmed scores available.")).toBeVisible();
  expect(screen.getByText("No imported individual results available.")).toBeVisible();
});
test("empty snapshot links to teams", async () => {
  setup({ teams: [] });
  expect(await screen.findByRole("link", { name: "View teams" })).toHaveAttribute("href", "/team");
});
test("expired session is reported", async () => {
  setup({}, 401);
  expect(await screen.findByRole("alert")).toHaveTextContent("Your dashboard session expired. Sign in again.");
});

test("official stats display the latest roster skill and retain observed match counts", async () => {
  const user = setup({ ...snapshot, teams: [{ ...team, players: [{ ...players[0], skill_level: 6 }] }] });
  await screen.findByRole("heading", { name: "Session performance" });
  await user.click(screen.getByText("Official APA roster statistics"));
  const official = within(screen.getByText("Official APA roster statistics").closest("details")!);
  const cells = within(official.getByRole("rowheader", { name: "Alex" }).closest("tr")!).getAllByRole("cell");
  expect(cells.map((cell) => cell.textContent)).toEqual(["6", "4", "3", "1", "75.0%"]);
});
