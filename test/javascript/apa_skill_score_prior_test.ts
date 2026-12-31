import test from "node:test";
import assert from "node:assert/strict";
import { scorePriorPopulation, EMPIRICAL_PRIOR_WEIGHT } from "../../app/javascript/apa/skillScorePrior.ts";
import { predictTwoSided } from "../../app/javascript/apa/twoSidedPrediction.ts";
import type { ScoreObservation } from "../../app/javascript/types/apa.ts";

const player = { skill_level: 3, alias_external_id: "a" };
const opponent = { skill_level: 5, alias_external_id: "b" };
const asOf = Date.parse("2025-02-01");
const score: ScoreObservation = {
  external_id: "x",
  match_external_id: "m",
  match_position: 1,
  starts_at: "2025-01-01",
  alias_external_id: "c",
  opponent_alias_external_id: "d",
  skill_level: 3,
  opponent_skill_level: 5,
  points: 3,
  opponent_points: 0,
  won: true,
};
const mirror: ScoreObservation = {
  ...score,
  external_id: "y",
  alias_external_id: "d",
  opponent_alias_external_id: "c",
  skill_level: 5,
  opponent_skill_level: 3,
  points: 0,
  opponent_points: 3,
  won: false,
};
function priorFor(rows: ScoreObservation[]) {
  return scorePriorPopulation({ m: { scores: rows } });
}

test("counts one official position, reverses the distribution, and excludes both focal aliases and nonpast results", () => {
  const prior = priorFor([
    score,
    mirror,
    { ...score, match_external_id: "own", alias_external_id: "a" },
    { ...score, match_external_id: "other", opponent_alias_external_id: "b" },
    { ...score, match_external_id: "future", starts_at: "2025-02-01" },
    { ...score, match_external_id: "undated", starts_at: null },
    { ...score, match_external_id: "invalid", points: 2.5 },
  ]);
  const direct = prior(player, opponent, asOf)!;
  assert.equal(direct.populationSampleSize, 1);
  assert.equal(direct.exactSkillSampleSize, 1);
  assert.equal(direct.skillGapSampleSize, 1);
  assert.ok(direct.probabilities[0] > direct.probabilities[5]);
  assert.deepEqual(prior(opponent, player, asOf)?.probabilities, [...direct.probabilities].reverse());
  assert.ok(Math.abs(direct.probabilities.reduce((a, b) => a + b, 0) - 1) < 1e-12);
  assert.equal(prior({ skill_level: 3 }, opponent, asOf), null);
});

test("excludes contradictory duplicate positions and provides no empirical prior without usable history", () => {
  assert.equal(priorFor([score, { ...score, points: 2 }])(player, opponent, asOf), null);
  assert.equal(priorFor([])(player, opponent, asOf), null);
});

test("same-skill population evidence is symmetric and prior evidence does not inflate player coverage", () => {
  const same = priorFor([{ ...score, opponent_skill_level: 3 }])(player, { ...opponent, skill_level: 3 }, asOf)!;
  assert.deepEqual(same.probabilities, [...same.probabilities].reverse());
  const scorePrior = priorFor([score, mirror])(player, opponent, asOf)!;
  const d = predictTwoSided(
    player,
    opponent,
    { ownRows: [], opponentRows: [] },
    { asOf, scorePrior, priorWeight: EMPIRICAL_PRIOR_WEIGHT },
  )!;
  assert.equal(d.scoreDistribution.sampleSize, 0);
  assert.equal(d.coverage, "none");
  assert.equal(d.scoreDistribution.historicalPrior, scorePrior);
  d.scoreDistribution.outcomes.forEach((o, i) =>
    assert.ok(Math.abs(o.probability - scorePrior.probabilities[i]) < 1e-12),
  );
  assert.ok(Math.abs(d.winProbability - d.scoreDistribution.winProbability) < 1e-12);
});
