import assert from "node:assert/strict";
import { test } from "node:test";
import type { EvidenceMap, ScoreObservation } from "../../app/javascript/types/apa.ts";
import { backtestOpponentUsage } from "../../app/javascript/apa/opponentUsageBacktest.ts";

const roster = Array.from({ length: 6 }, (_, id) => ({
  id, alias_external_id: "p" + id, name: "Player " + id, skill_level: 3,
}));
const rosters = new Map([["opponent", roster]]);
function match(id: string, date: string, players: number[]): ScoreObservation[] {
  return players.map((player, i) => ({
    external_id: id + "-" + i,
    match_external_id: id,
    match_position: i + 1,
    starts_at: date,
    team_external_id: "opponent",
    opponent_team_external_id: "us",
    alias_external_id: "p" + player,
    opponent_alias_external_id: "ours" + i,
    skill_level: 3,
    opponent_skill_level: 3,
    points: 2,
    opponent_points: 1,
    won: true,
  }));
}
const first = match("first", "2026-11-01T00:00:00Z", [0, 1, 2, 3, 4]);
const later = match("later", "2026-12-01T00:00:00Z", [0, 1, 2, 3, 4]);
const history: EvidenceMap = { first: { scores: first }, later: { scores: later } };

test("backtest uses only earlier complete matches, compares actual legal lineup log loss", () => {
  const result = backtestOpponentUsage(history, rosters, Date.parse("2026-12-31T00:00:00Z"));
  assert.equal(result.count, 1);
  assert.equal(result.historicalSamples, 1);
  assert.ok(result.historicalLoss! < result.uniformLoss!);
  assert.ok(result.historicalBrier! < result.uniformBrier!);
});

test("adding future results never leaks into past evaluation", () => {
  const baseline = backtestOpponentUsage(history, rosters, Date.parse("2026-12-31T00:00:00Z"));
  const withFuture = backtestOpponentUsage(
    { ...history, future: { scores: match("future", "2027-03-01T00:00:00Z", [0, 1, 2, 3, 5]) } },
    rosters,
    Date.parse("2026-12-31T00:00:00Z"),
  );
  assert.deepEqual(baseline, withFuture);
});

test("cold-start history is excluded from backtesting rather than counted as a model win", () => {
  const result = backtestOpponentUsage({ first: { scores: first } }, rosters, Date.parse("2026-12-31T00:00:00Z"));
  assert.equal(result.count, 0);
  assert.equal(result.uniformLoss, null);
  assert.equal(result.historicalLoss, null);
});
