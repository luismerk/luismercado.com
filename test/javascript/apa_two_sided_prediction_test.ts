import test from "node:test";
import assert from "node:assert/strict";
import { predictTwoSided } from "../../app/javascript/apa/twoSidedPrediction.ts";
const player = { skill_level: 3, alias_external_id: "a" },
  opponent = { skill_level: 4, alias_external_id: "b" };
const row = {
  external_id: "1",
  match_external_id: "m",
  match_position: 1,
  starts_at: "2025-01-01",
  skill_level: 4,
  opponent_skill_level: 3,
  points: 0,
  opponent_points: 3,
  won: false,
  opponent_alias_external_id: "a",
};
const options = { asOf: Date.parse("2025-02-01"), halfLifeDays: null };
test("opponent losses increase focal win probability", () => {
  const d = predictTwoSided(player, opponent, { ownRows: [], opponentRows: [row] }, options)!.scoreDistribution;
  assert.ok(d.winProbability > 0.5);
  assert.equal(d.sampleSize, 1);
});
test("shared match and future evidence are not counted twice", () => {
  const own = {
    ...row,
    external_id: "2",
    skill_level: 3,
    opponent_skill_level: 4,
    points: 3,
    opponent_points: 0,
    won: true,
    opponent_alias_external_id: "b",
  };
  const d = predictTwoSided(
    player,
    opponent,
    { ownRows: [own], opponentRows: [row, { ...row, match_external_id: "future", starts_at: "2025-03-01" }] },
    options,
  )!.scoreDistribution;
  assert.equal(d.sampleSize, 1);
});

test("opponent observations require their own current skill and a source position", () => {
  const bad = [
    { ...row, match_external_id: "wrong-opponent-skill", skill_level: 5 },
    { ...row, match_external_id: "missing-position", match_position: null },
    { ...row, match_external_id: "contradictory", won: true },
  ];
  const prediction = predictTwoSided(player, opponent, { ownRows: [], opponentRows: [row, ...bad] }, options)!;
  assert.equal(prediction.scoreDistribution.sampleSize, 1);
  assert.equal(prediction.contributingMatches[0].evidencePerspective, "opponent");
  assert.equal(prediction.contributingMatches[0].points, 3);
});

test("opponent-only observations never become our player history", () => {
  const result = predictTwoSided(player, opponent, { ownRows: [], opponentRows: [row] }, options)!;
  assert.equal(result.scoreDistribution.sampleSize, 1);
  assert.equal(result.scoreDistribution.ownSampleSize, 0);
  assert.equal(result.scoreDistribution.opponentSampleSize, 1);
});

test("two perspectives of one encounter count as own evidence only once", () => {
  const own = {
    ...row,
    external_id: "own",
    skill_level: 3,
    opponent_skill_level: 4,
    points: 3,
    opponent_points: 0,
    won: true,
    opponent_alias_external_id: "b",
  };
  const result = predictTwoSided(player, opponent, { ownRows: [own], opponentRows: [row] }, options)!;
  assert.equal(result.scoreDistribution.sampleSize, 1);
  assert.equal(result.scoreDistribution.ownSampleSize, 1);
  assert.equal(result.scoreDistribution.opponentSampleSize, 0);
});

test("reverse evidence uses decreasing skill distance weights without changing historical skills", () => {
  const prediction = predictTwoSided(
    { ...player, skill_level: 6 }, opponent,
    { ownRows: [], opponentRows: [3, 4, 5, 6].map(skill => ({ ...row, match_external_id: String(skill), opponent_skill_level: skill, opponent_alias_external_id: "other" })) },
    options,
  )!;
  assert.equal(prediction.scoreDistribution.opponentSampleSize, 4);
  assert.equal(prediction.scoreDistribution.sameLevelSampleSize, 1);
  assert.deepEqual(prediction.contributingMatches.map(r => r.baseWeight), [0.015625, 0.0625, 0.25, 1]);
  assert.deepEqual(prediction.contributingMatches.map(r => r.skill_level), [3, 4, 5, 6]);
});
