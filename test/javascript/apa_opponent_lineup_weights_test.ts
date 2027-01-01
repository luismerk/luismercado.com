import assert from "node:assert/strict";
import { test } from "node:test";
import type { EvidenceMap, ScoreObservation } from "../../app/javascript/types/apa.ts";
import { historicalOpponentAppearances, opponentLineupWeights } from "../../app/javascript/apa/opponentLineupWeights.ts";

const first = { player_ids: [0, 1, 2, 3, 4] };
const second = { player_ids: [0, 1, 2, 3, 5] };
const legal = [first, second];
const opponents = Array.from({ length: 6 }, (_, id) => ({ id, name: "Player " + id, alias_external_id: "p" + id }));
const cutoff = Date.parse("2026-12-15T19:00:00Z");
function scores(id: string, date: string, ids: number[], team = "opponent"): ScoreObservation[] {
  return ids.map((i, position) => ({
    external_id: id + "-" + position,
    match_external_id: id,
    match_position: position + 1,
    team_external_id: team,
    opponent_team_external_id: "us",
    alias_external_id: "p" + i,
    opponent_alias_external_id: "ours" + position,
    player_external_id: String(i),
    starts_at: date,
    points: 2,
    opponent_points: 1,
    skill_level: 3,
    opponent_skill_level: 3,
    won: true,
  }));
}
function from(...rows: ScoreObservation[][]) {
  return Object.fromEntries(rows.map((r) => [r[0].match_external_id!, { scores: r }])) as EvidenceMap;
}
const earlier = scores("earlier", "2026-12-01T19:00:00Z", first.player_ids);
const other = scores("other", "2026-12-05T19:00:00Z", second.player_ids);
const target = scores("target", "2026-12-15T19:00:00Z", first.player_ids);
const future = scores("future", "2027-01-01T19:00:00Z", second.player_ids);

test("no verified appearances preserves normalized equal probabilities", () => {
  const result = opponentLineupWeights(legal, opponents, [], "opponent", cutoff);
  assert.deepEqual(result.weights, [0.5, 0.5]);
  assert.equal(result.source, "uniform");
  assert.equal(result.sampleSize, 0);
});

test("complete official matches are counted once and cutoff prevents future leakage", () => {
  const appearances = historicalOpponentAppearances([], from(earlier, earlier.map((row) => ({ ...row, external_id: row.external_id + ":mirror" })), target, future));
  const weights = opponentLineupWeights(legal, opponents, appearances, "opponent", cutoff);
  assert.equal(weights.sampleSize, 1);
  assert.equal(weights.source, "historical");
  assert.ok(weights.weights[0] > weights.weights[1]);
  assert.ok(Math.abs(weights.weights.reduce((a, b) => a + b, 0) - 1) < 1e-12);
});

test("partial, ambiguous and other-team matches do not change weights", () => {
  const invalid = [
    scores("partial", "2026-12-03T19:00:00Z", [0, 1, 2, 3]),
    scores("ambiguous", "2026-12-04T19:00:00Z", first.player_ids).concat({
      ...earlier[0],
      external_id: "conflict",
      match_external_id: "ambiguous",
      alias_external_id: "different",
    }),
    scores("different", "2026-12-02T19:00:00Z", second.player_ids, "other team"),
  ];
  const weights = opponentLineupWeights(legal, opponents, historicalOpponentAppearances([], from(...invalid)), "opponent", cutoff);
  assert.equal(weights.sampleSize, 0);
  assert.equal(weights.source, "uniform");
});

test("old or removed-roster combinations receive no current lineup evidence", () => {
  const old = scores("old", "2025-01-01T19:00:00Z", first.player_ids);
  const removed = scores("removed", "2026-12-01T19:00:00Z", [0, 1, 2, 3, 8]);
  const weights = opponentLineupWeights(legal, opponents, historicalOpponentAppearances([], from(old, removed)), "opponent", cutoff);
  assert.equal(weights.sampleSize, 0);
  assert.deepEqual(weights.weights, [0.5, 0.5]);
});

test("earlier match frequency increases weight without eliminating unseen lineups", () => {
  const histories = Array.from({ length: 10 }, (_, index) =>
    scores("repeat" + index, "2026-12-01T19:00:00Z", first.player_ids));
  const weights = opponentLineupWeights(legal, opponents, historicalOpponentAppearances([], from(...histories)), "opponent", cutoff);
  assert.equal(weights.sampleSize, 10);
  assert.ok(weights.weights[0] > 0.7);
  assert.ok(weights.weights[1] > 0);
});
