import { afterEach, expect, test, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { lineupPlanningModel } from "../../app/javascript/apa/lineupPlanning";
import { planningPlayer } from "../../app/javascript/apa/lineupCombinations";
import SessionOutlookScreen from "../../app/javascript/apa/SessionOutlookScreen";
import LineupsScreen from "../../app/javascript/apa/LineupsScreen";

const own = Array.from({ length: 7 }, (_, i) => ({
  name: "Own " + i,
  external_id: String(i + 1),
  alias_external_id: "a" + i,
  skill_level: i < 5 ? 3 : null,
}));
const rivals = Array.from({ length: 5 }, (_, i) => ({
  name: "Rival " + i,
  external_id: String(i + 21),
  alias_external_id: "b" + i,
  skill_level: 3 as number | null,
}));
const home = { external_id: "12", name: "Own" };
const away = { external_id: "13", name: "Rival" };
const match = { external_id: "99", week: 2, starts_at: "2099-01-01", home, away };
const team = {
  ...home,
  in_latest_sync: true,
  players: own,
  opponent_rosters: { "13": { players: rivals } },
  schedule: { matches: [match] },
};
const score = (player: (typeof own)[number], i: number) => ({
  external_id: `score-${player.external_id}-${i}`,
  match_external_id: `match-${player.external_id}-${i}`,
  match_position: 1,
  player_external_id: player.external_id,
  alias_external_id: player.alias_external_id,
  opponent_alias_external_id: "historical-rival-" + i,
  skill_level: 3,
  opponent_skill_level: 3,
  points: 0,
  opponent_points: 3,
  won: false,
  starts_at: "2025-12-01",
});
const ownRows = own.slice(0, 5).flatMap((p) => [score(p, 1), score(p, 2)]);
const opponentRows = rivals.flatMap((p) => Array.from({ length: 10 }, (_, i) => score(p, i)));
const normalizedHistory = { h: { scores: [...ownRows, ...opponentRows] } };
const empty = { availability: {}, required_player_ids: [], lineup_player_ids: [] };
afterEach(() => vi.useRealTimers());
function model(allowConditional = false, teamOverride = team, history = normalizedHistory, required: string[] = []) {
  vi.setSystemTime(new Date("2026-01-01T12:00:00Z"));
  return lineupPlanningModel({
    team: teamOverride,
    match,
    players: teamOverride.players.map((p) => planningPlayer({ ...p, id: p.external_id })),
    normalizedHistory: history,
    unavailable: [],
    required,
    preferred: [],
    strategy: "win",
    allowConditional,
  });
}

test("default prioritizes verified own-player evidence; opt-in can rank optimistic provisional players", () => {
  const normal = model();
  const conditional = model(true);
  expect(normal.recommended.player_ids).toEqual(own.slice(0, 5).map((p) => p.external_id));
  expect(normal.candidates).toHaveLength(21);
  expect(normal.recommended.projection.optimalPairing!.ownCoverage).toBe(1);
  expect(conditional.recommended.player_ids).toContain("6");
  expect(conditional.recommended.player_ids).toContain("7");
  expect(conditional.recommended.projection.optimalPairing!.ownCoverage).toBe(0.6);
  expect(conditional.recommended.projection.optimalPairing!.coverage).toBe(1);
  expect(conditional.recommended.projection.optimalPairing!.opponentCoverage).toBe(1);
  const a = conditional.predictions.get("6")!.get(0)!.scoreDistribution;
  const b = conditional.predictions.get("7")!.get(0)!.scoreDistribution;
  expect(a.ownSampleSize).toBe(0);
  expect(a.opponentSampleSize).toBe(10);
  expect(a.outcomes).toEqual(b.outcomes);
});

test("confirmed-skill players with no personal results do not outrank fully supported legal lineups by default", () => {
  const confirmed = { ...team, players: own.map((p) => ({ ...p, skill_level: 3 })) };
  const result = model(false, confirmed);
  expect(result.recommended.player_ids).toEqual(own.slice(0, 5).map((p) => p.external_id));
  expect(model(true, confirmed).recommended.projection.optimalPairing!.ownCoverage).toBe(0.6);
});

test("a required provisional player is retained in legal selections but needs explicit opt-in for a forecast", () => {
  const result = model(false, team, normalizedHistory, ["7"]);
  expect(result.recommended).toBeUndefined();
  expect(result.blockedByEvidence).toBe(true);
  expect(result.candidates.every((l) => l.player_ids.includes("7"))).toBe(true);
  expect(model(true, team, normalizedHistory, ["7"]).recommended.player_ids).toContain("7");
});

test("opponent-only historical results and an unrated opposing roster do not silently qualify a forecast", () => {
  const noOwn = { h: { scores: opponentRows } };
  expect(model(false, team, noOwn).recommended).toBeUndefined();
  expect(model(true, team, noOwn).recommended.projection.optimalPairing!.ownCoverage).toBe(0);
  const opponentProvisional = {
    ...team,
    opponent_rosters: { "13": { players: rivals.map((p, i) => (i === 0 ? { ...p, skill_level: null } : p)) } },
  };
  expect(model(false, opponentProvisional).recommended).toBeUndefined();
  expect(model(true, opponentProvisional).recommended).toBeDefined();
});

test("session outlook carries explicit conditional scenarios into the match planner", async () => {
  vi.setSystemTime(new Date("2026-01-01T12:00:00Z"));
  sessionStorage.clear();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => ({
      ok: true,
      status: 200,
      json: async () =>
        url === "/api/league-snapshot" ? { teams: [team], history_evidence: normalizedHistory } : empty,
    })),
  );
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={["/session-outlook"]}>
      <Routes>
        <Route path="/session-outlook" element={<SessionOutlookScreen />} />
        <Route path="/lineups" element={<LineupsScreen />} />
      </Routes>
    </MemoryRouter>,
  );
  expect(await screen.findByText(/Own 5\/5 · Opponent 5\/5/)).toBeVisible();
  await user.click(screen.getByLabelText("Allow provisional and less-supported lineups"));
  const evidence = await screen.findByText(/Own 3\/5 · Opponent 5\/5/, {}, { timeout: 10000 });
  const detail = evidence.closest("details")!;
  detail.open = true;
  fireEvent(detail, new Event("toggle"));
  const link = within(detail).getByRole("link", { name: "View match plan" });
  expect(link).toHaveAttribute("href", "/lineups?team=12&match=99&strategy=points&conditional=1");
  await user.click(link);
  await user.click(await screen.findByRole("button", { name: "Continue to matchup strategy" }, { timeout: 10000 }));
  expect(screen.getByLabelText("Allow provisional and less-supported lineups")).toBeChecked();
  expect(screen.getByText(/Own-player evidence: 3\/5/)).toBeVisible();
}, 20000);
