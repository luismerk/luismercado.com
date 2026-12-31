import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { expect, test } from "vitest";
import MatchupMatrix from "../../app/javascript/apa/MatchupMatrix.tsx";

const player = { id: "1", external_id: "1", alias_external_id: "101", name: "Player One", skill_level: 3 };
const opponent = { external_id: "2", alias_external_id: "202", name: "Opponent One", skill_level: 3 };
import type { ScoreObservation } from "../../app/javascript/types/apa.ts";
const row = {
  external_id: "history:a",
  match_external_id: "a",
  match_position: 1,
  player_external_id: "1",
  alias_external_id: "101",
  opponent_alias_external_id: "202",
  opponent_name: "Historical Rival",
  skill_level: 3,
  opponent_skill_level: 3,
  won: true,
  points: 3,
  opponent_points: 0,
  starts_at: "2026-01-01",
};
function setup(rows: ScoreObservation[] = [row], players = [player], opponents = [opponent], starts_at = "2099-01-01") {
  const team = { external_id: "12", name: "Own", players, opponent_rosters: { "13": { players: opponents } } };
  const match = {
    external_id: "99",
    home: { external_id: "12", name: "Own" },
    away: { external_id: "13", name: "Rival" },
    starts_at,
  };
  const normalizedHistory = { a: { scores: rows } };
  render(
    <MemoryRouter>
      <MatchupMatrix team={team} match={match} normalizedHistory={normalizedHistory} players={players} />
    </MemoryRouter>,
  );
  return userEvent.setup();
}
const cell = () => screen.getByRole("button", { name: /Player One versus Opponent One:/ });
async function audit(rows: ScoreObservation[] = [row]) {
  const user = setup(rows);
  await user.click(cell());
  return within(screen.getByRole("heading", { name: "Player One vs Opponent One" }).closest("section")!);
}
test("winning evidence produces positive points tone", () => {
  setup();
  expect(cell()).toHaveAttribute("data-tone", "positive");
  expect(cell()).toHaveAccessibleName(/1 matches/);
});
test("losing evidence produces negative points tone", () => {
  setup([{ ...row, won: false, points: 0, opponent_points: 3 }]);
  expect(cell()).toHaveAttribute("data-tone", "negative");
});
test("balanced evidence produces neutral win probability tone", async () => {
  const user = setup([
    row,
    { ...row, external_id: "history:b", match_external_id: "b", won: false, points: 0, opponent_points: 3 },
  ]);
  await user.click(screen.getByRole("button", { name: "Win %" }));
  expect(cell()).toHaveAttribute("data-tone", "even");
});
test("win metric reflects positive evidence", async () => {
  const user = setup();
  await user.click(screen.getByRole("button", { name: "Win %" }));
  expect(cell()).toHaveAttribute("data-tone", "positive");
  expect(Number(cell().textContent.replace("%", ""))).toBeGreaterThan(50);
});
test("win metric reflects negative evidence", async () => {
  const user = setup([{ ...row, won: false, points: 0, opponent_points: 3 }]);
  await user.click(screen.getByRole("button", { name: "Win %" }));
  expect(Number(cell().textContent.replace("%", ""))).toBeLessThan(50);
});
test("audit exposes direct same-skill evidence", async () => {
  const panel = await audit();
  expect(panel.getByText(/1 observations · effective N 1.0 · 1 same opponent SL · 1 direct same-SL/)).toBeVisible();
});
test("audit links to original official match", async () => {
  const panel = await audit();
  expect(panel.getByRole("link", { name: "APA #a" })).toHaveAttribute(
    "href",
    "https://league.poolplayers.com/Philadelphia/match/a",
  );
});
test("audit displays recorded opponent and score", async () => {
  const panel = await audit();
  expect(panel.getByRole("cell", { name: "Historical Rival" })).toBeVisible();
  expect(panel.getByRole("cell", { name: "3 / 0" })).toBeVisible();
  expect(panel.getByRole("cell", { name: "Win" })).toBeVisible();
});
test("audit displays loss result", async () => {
  const panel = await audit([{ ...row, won: false, points: 0, opponent_points: 3 }]);
  expect(panel.getByRole("cell", { name: "Loss" })).toBeVisible();
});
test("different opponent skill receives reduced base weight", async () => {
  const panel = await audit([{ ...row, opponent_skill_level: 4 }]);
  expect(panel.getByRole("cell", { name: "0.25" })).toBeVisible();
  expect(panel.getByText(/0 same opponent SL · 0 direct same-SL/)).toBeVisible();
});
test("same skill without direct identity receives unit weight", async () => {
  const panel = await audit([{ ...row, opponent_alias_external_id: "999" }]);
  expect(panel.getByText(/1 same opponent SL · 0 direct same-SL/)).toBeVisible();
  expect(panel.getByRole("cell", { name: "1" })).toBeVisible();
});
test("duplicate match position counted only once", async () => {
  const panel = await audit([row, { ...row, external_id: "duplicate" }]);
  expect(panel.getByText(/1 observations/)).toBeVisible();
});
test("missing source match ID is excluded because it cannot be deduplicated", () => {
  setup([{ ...row, match_external_id: null }]);
  expect(cell()).toHaveAttribute("data-tone", "unknown");
});
test("missing opponent name falls back to unknown", async () => {
  const panel = await audit([{ ...row, opponent_name: null }]);
  expect(panel.getByRole("cell", { name: "Unknown" })).toBeVisible();
});
test.each([
  ["undated", { starts_at: null }],
  ["future", { starts_at: "2099-02-01" }],
  ["different own skill", { skill_level: 4 }],
  ["contradictory points", { points: 0, opponent_points: 3 }],
])("%s evidence does not populate score cell", (_label, changes) => {
  setup([{ ...row, ...changes }]);
  expect(cell()).toHaveAttribute("data-tone", "unknown");
});
test("empty available roster shows explicit message", () => {
  setup([], []);
  expect(screen.getByText("No available players with known skill levels.")).toBeVisible();
  expect(screen.queryByRole("table")).not.toBeInTheDocument();
});
test("verified identities link to player profiles", () => {
  setup();
  expect(screen.getByTitle("Player One")).toHaveAttribute("href", "/players/101");
  expect(screen.getByTitle("Opponent One")).toHaveAttribute("href", "/players/202");
});

test("opponent losses provide positive focal evidence with a source label", async () => {
  const panel = await audit([
    {
      ...row,
      player_external_id: "2",
      alias_external_id: "202",
      opponent_alias_external_id: "999",
      points: 0,
      opponent_points: 3,
      won: false,
    },
  ]);
  expect(cell()).toHaveAttribute("data-tone", "positive");
  expect(panel.getByText(/Opponent history \(reversed\)/)).toBeVisible();
  expect(panel.getByRole("cell", { name: "3 / 0" })).toBeVisible();
});

test("the shared matchup forecast uses a separate skill-conditioned population prior", async () => {
  const panel = await audit([
    row,
    {
      ...row,
      external_id: "population:b",
      match_external_id: "b",
      alias_external_id: "303",
      player_external_id: "3",
      opponent_alias_external_id: "404",
      points: 2,
      opponent_points: 1,
    },
  ]);
  expect(panel.getByText(/Skill-conditioned prior \(1 exact-SL population results\)/)).toBeVisible();
  expect(panel.getByText(/1 observations · effective N/)).toBeVisible();
  expect(panel.getByText(/Most likely score:/)).toBeVisible();
});
