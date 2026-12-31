import { fireEvent, render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, expect, test, vi } from "vitest";
import SessionOutlookScreen from "../../app/javascript/apa/SessionOutlookScreen";
import LineupsScreen from "../../app/javascript/apa/LineupsScreen";
import { lineupPlanningModel } from "../../app/javascript/apa/lineupPlanning";
import type { LeagueSnapshot, ScoreObservation } from "../../app/javascript/types/apa.ts";

const players = Array.from({ length: 6 }, (_, i) => ({
  external_id: String(i + 1),
  alias_external_id: "a" + i,
  name: "Own " + i,
  skill_level: 3,
}));
const rivals = Array.from({ length: 5 }, (_, i) => ({
  external_id: String(i + 21),
  alias_external_id: "b" + i,
  name: "Rival " + i,
  skill_level: 3,
}));
const home = { external_id: "12", name: "Own" };
const away = { external_id: "13", name: "Rival" };
const matches = Array.from({ length: 4 }, (_, i) => ({
  external_id: String(99 + i),
  week: i + 1,
  starts_at: i === 0 ? "2026-12-01" : "2099-01-01",
  home,
  away,
  ...(i === 0 ? { scored: true, status: "COMPLETED", scores: { home: 8, away: 6 } } : {}),
}));
const history = players.map((p, i): ScoreObservation => ({
  external_id: "h" + i,
  match_external_id: "h" + i,
  match_position: 1,
  player_external_id: p.external_id,
  alias_external_id: p.alias_external_id,
  opponent_alias_external_id: "historical-" + i,
  skill_level: 3,
  opponent_skill_level: 3,
  points: 2,
  opponent_points: 1,
  won: true,
  starts_at: "2026-11-01",
}));
const actual = players.slice(0, 5).map((p, i): ScoreObservation => ({
  ...history[i],
  external_id: "actual-" + i,
  match_external_id: "99",
  team_external_id: "12",
  match_position: i + 1,
  starts_at: "2026-12-01",
}));
const plan = { availability: {}, required_player_ids: [], lineup_player_ids: [] };
function snapshot(provisional = false): LeagueSnapshot {
  return {
    teams: [
      {
        ...home,
        in_latest_sync: true,
        players: players.map((p, i) => (i === 5 && provisional ? { ...p, skill_level: null } : p)),
        opponent_rosters: { "13": { players: rivals } },
        schedule: { matches },
      },
    ],
    history_evidence: { history: { scores: history }, "99": { scores: actual } },
  };
}
afterEach(() => vi.useRealTimers());
function setup(data: LeagueSnapshot) {
  vi.setSystemTime(new Date("2026-12-31T00:00:00Z"));
  sessionStorage.clear();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => ({
      ok: true,
      status: 200,
      json: async () => (url === "/api/league-snapshot" ? data : plan),
    })),
  );
  render(
    <MemoryRouter initialEntries={["/session-outlook"]}>
      <Routes>
        <Route path="/session-outlook" element={<SessionOutlookScreen />} />
        <Route path="/lineups" element={<LineupsScreen />} />
      </Routes>
    </MemoryRouter>,
  );
  return userEvent.setup();
}
function planningLinks() {
  return Array.from(document.querySelectorAll<HTMLAnchorElement>('.apa-session-week a[href^="/lineups?"]'));
}
function rosterFrom(link: HTMLElement) {
  return new URL(link.getAttribute("href")!, "https://example.com").searchParams.getAll("rotationPlayer");
}
async function waitForWeeks() {
  await waitFor(() => expect(planningLinks()).toHaveLength(3), { timeout: 15000 });
}
test("default remains strongest; rotation balances known and future appearances and carries chosen pairing to planner", async () => {
  const user = setup(snapshot());
  expect(await screen.findByLabelText("Session lineup approach")).toHaveValue("best");
  await waitForWeeks();
  const table = within(screen.getByRole("region", { name: "Playing-time projection" })).getByRole("table");
  expect(table).toBeVisible();
  const defaultCounts = within(table)
    .getAllByRole("row")
    .slice(1)
    .map((row) => Number(row.children[3].textContent));
  expect(defaultCounts.sort((a, b) => a - b)).toEqual([0, 3, 3, 3, 3, 3]);
  expect(planningLinks().every((link) => rosterFrom(link).length === 0)).toBe(true);
  await user.selectOptions(screen.getByLabelText("Session lineup approach"), "rotation");
  await waitForWeeks();
  const links = planningLinks();
  const rosters = links.map(rosterFrom);
  expect(rosters.every((ids) => ids.length === 5)).toBe(true);
  expect(rosters[0]).not.toEqual(players.slice(0, 5).map((p) => p.external_id));
  expect(rosters[0]).not.toEqual(rosters[1]);
  expect(rosters[1]).not.toEqual(rosters[2]);
  const totals = within(screen.getByRole("region", { name: "Playing-time projection" }))
    .getAllByRole("row")
    .slice(1)
    .map((row) => Number(row.lastElementChild!.textContent));
  expect(totals.reduce((a, b) => a + b, 0)).toBe(20);
  expect(Math.max(...totals) - Math.min(...totals)).toBeLessThanOrEqual(1);
  const detail = links[0].closest("details")!;
  const score = detail.querySelector(".apa-outlook-score")!.textContent!;
  const probability = detail.querySelector(".apa-outlook-probability")!.textContent!.match(/\d+\.\d+%/)![0];
  detail.open = true;
  fireEvent(detail, new Event("toggle"));
  await user.click(links[0]);
  await user.click(await screen.findByRole("button", { name: "Continue to matchup strategy" }, { timeout: 10000 }));
  expect(screen.getByText(/Season rotation recommendation/)).toBeVisible();
  const recommendation = screen.getByRole("heading", { name: "Recommended lineup" }).closest("section")!;
  expect(within(recommendation).getByText(/Most likely final score/).previousElementSibling).toHaveTextContent(score);
  expect(within(recommendation).getByText("Win probability").previousElementSibling).toHaveTextContent(probability);
  const names = [...recommendation.querySelectorAll(".apa-strategy-roster li > span:first-child")]
    .map((card) => card.textContent)
    .sort();
  expect(names).toEqual(rosters[0].map((id) => players.find((p) => p.external_id === id)!.name).sort());
  await user.click(screen.getByRole("button", { name: "Show best standalone lineup" }));
  expect(screen.queryByText(/Season rotation recommendation/)).not.toBeInTheDocument();
}, 30000);

test("rotation includes provisional SL3 players with equivalent historical evidence", async () => {
  const user = setup(snapshot(true));
  await user.selectOptions(await screen.findByLabelText("Session lineup approach"), "rotation");
  await waitForWeeks();
  const rosters = planningLinks().map(rosterFrom);
  expect(rosters.every((ids) => ids.length === 5)).toBe(true);
  expect(rosters[0]).toContain("6");
  expect(rosters[0]).not.toEqual(rosters[1]);
  expect(rosters[1]).not.toEqual(rosters[2]);
  expect(screen.queryByText("Repeat unavoidable")).not.toBeInTheDocument();
}, 30000);

test("rotation obeys required and unavailable players and stale linked roster falls back", () => {
  vi.setSystemTime(new Date("2026-12-31T00:00:00Z"));
  const data = snapshot();
  const team = data.teams[0];
  const args = {
    team,
    match: matches[1],
    players: players.map((p) => ({ ...p, id: p.external_id })),
    normalizedHistory: data.history_evidence,
    unavailable: ["1"],
    required: ["6"],
    strategy: "points",
    preferred: [],
  };
  const rotated = lineupPlanningModel({
    ...args,
    rotationContext: { appearances: new Map(), previousIds: ["2", "3", "4", "5", "6"] },
  });
  expect(rotated.recommended.player_ids).toEqual(["2", "3", "4", "5", "6"]);
  expect(rotated.rotationRepeated).toBe(true);
  const stale = lineupPlanningModel({ ...args, rotationLineupIds: ["1", "2", "3", "4", "5"] });
  expect(stale.rotationApplied).toBe(false);
  expect(stale.recommended.player_ids).toEqual(rotated.recommended.player_ids);
});

test("rotation includes an unranked player without personal history", async () => {
  const data = snapshot(true);
  data.history_evidence!.history.scores = history.slice(0, 5);
  const user = setup(data);
  await user.selectOptions(await screen.findByLabelText("Session lineup approach"), "rotation");
  await waitForWeeks();
  expect(planningLinks().map(rosterFrom)[0]).toContain("6");
  const row = within(screen.getByRole("region", { name: "Playing-time projection" })).getByRole("row", {
    name: /Own 5/,
  });
  expect(within(row).getByText("3*")).toBeVisible();
  expect(Number(row.children[3].textContent)).toBeGreaterThan(0);
}, 30000);
