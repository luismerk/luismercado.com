import type {
  ScoreObservation,
  SkillPlayer,
  PredictionOptions,
  ScoreDistribution,
  HistoricalScorePrior,
} from "../types/apa.ts";
import { isInteger, timestamp } from "../types/apa.ts";

export type PredictionPlayer = SkillPlayer & { alias_external_id?: string | null };
type WeightedObservation = {
  row: ScoreObservation & { skill_level: number; opponent_skill_level: number };
  direct: boolean;
  sameLevel: boolean;
  baseWeight: number;
  recency: number;
  weight: number;
};

// Transparent, provisional estimates from imported 8-ball results.
// One observation per official match position and player perspective.
const validSkill = (value: unknown): value is number => isInteger(value) && value >= 2 && value <= 7;
const validPoints = (value: unknown): value is number => isInteger(value) && value >= 0 && value <= 3;
const PRIOR_WEIGHT = 8;
export const DEFAULT_HALF_LIFE_DAYS = 365;
const DAY_MS = 86400000;
export function recencyWeight(ageDays: number, halfLifeDays = DEFAULT_HALF_LIFE_DAYS) {
  return 2 ** (-ageDays / halfLifeDays);
}

function observationWeight(direct: boolean, sameLevel: boolean, decay: number | null, distance: number) {
  if (sameLevel) {
    return direct ? 2 : 1;
  }
  return (decay ?? 0.25) ** distance;
}

function coverageLabel(evidence: readonly WeightedObservation[]) {
  if (evidence.length === 0) {
    return "none";
  }
  return evidence.filter((item) => item.sameLevel).length < 5 ? "limited" : "developing";
}

function observations(
  player: PredictionPlayer & { skill_level: number },
  opponent: PredictionPlayer & { skill_level: number },
  rows: readonly ScoreObservation[],
  {
    asOf,
    halfLifeDays,
    skillDistanceDecay,
    evidenceMultipliers,
  }: Required<Pick<PredictionOptions, "asOf" | "halfLifeDays" | "skillDistanceDecay" | "evidenceMultipliers">>,
) {
  const seen = new Set();
  return (rows || [])
    .filter((row): row is ScoreObservation & { skill_level: number; opponent_skill_level: number } => {
      const key = JSON.stringify([row.match_external_id, row.match_position]);
      const reverse = evidenceMultipliers?.has(key);
      if (
        !row.external_id ||
        !validSkill(row.skill_level) ||
        !validSkill(row.opponent_skill_level) ||
        (!reverse && row.skill_level !== player.skill_level) ||
        typeof row.won !== "boolean"
      ) {
        return false;
      }
      if (
        asOf != null &&
        (!row.starts_at || !Number.isFinite(timestamp(row.starts_at)) || timestamp(row.starts_at) >= asOf)
      ) {
        return false;
      }
      const identity = row.match_external_id && row.match_position != null ? key : row.external_id;
      if (seen.has(identity)) {
        return false;
      }
      seen.add(identity);
      return true;
    })
    .map((row) => {
      const direct = Boolean(
        opponent.alias_external_id && row.opponent_alias_external_id === opponent.alias_external_id,
      );
      const reverse = evidenceMultipliers?.has(JSON.stringify([row.match_external_id, row.match_position]));
      const distance = reverse
        ? Math.abs(row.skill_level - player.skill_level)
        : Math.abs(row.opponent_skill_level - opponent.skill_level);
      const sameLevel = distance === 0;
      // Mutually exclusive weights: no observation is counted twice.
      const baseWeight = observationWeight(direct, sameLevel, skillDistanceDecay, distance);
      const recency =
        asOf == null || halfLifeDays === null
          ? 1
          : recencyWeight((asOf - timestamp(row.starts_at)) / DAY_MS, halfLifeDays);
      const key =
        row.match_external_id && row.match_position != null
          ? JSON.stringify([row.match_external_id, row.match_position])
          : row.external_id;
      const multiplier = evidenceMultipliers?.get(key) ?? 1;
      return {
        row,
        direct: direct && sameLevel,
        sameLevel,
        baseWeight,
        recency,
        weight: baseWeight * recency * multiplier,
      };
    });
}

// Symmetric Dirichlet prior across legal APA 8-ball score pairs.
// Partial or contradictory score records cannot establish a joint outcome.
export const SCORE_PAIRS = [
  [3, 0],
  [2, 0],
  [2, 1],
  [1, 2],
  [0, 2],
  [0, 3],
];
function scoreDistribution(
  evidence: readonly WeightedObservation[],
  priorWeight: number,
  scorePrior: HistoricalScorePrior | null,
): ScoreDistribution {
  const counts = SCORE_PAIRS.map((_, i) => priorWeight * (scorePrior?.probabilities[i] ?? 1 / SCORE_PAIRS.length));
  let sampleSize = 0;
  let sameLevelSampleSize = 0;
  let directSampleSize = 0;
  let evidenceWeight = 0;
  let squaredWeight = 0;
  for (const { row, weight, sameLevel, direct } of evidence) {
    const index = SCORE_PAIRS.findIndex(([a, b]) => a === row.points && b === row.opponent_points && a > b === row.won);
    if (index < 0) {
      continue;
    }
    counts[index] += weight;
    sampleSize++;
    if (sameLevel) {
      sameLevelSampleSize++;
    }
    if (direct) {
      directSampleSize++;
    }
    evidenceWeight += weight;
    squaredWeight += weight ** 2;
  }
  const total = counts.reduce((a, b) => a + b, 0);
  const outcomes = SCORE_PAIRS.map(([points, opponentPoints], i) => ({
    points,
    opponentPoints,
    probability: counts[i] / total,
  }));
  return {
    outcomes,
    priorWeight,
    ...(scorePrior ? { historicalPrior: scorePrior } : {}),
    sampleSize,
    ownSampleSize: sampleSize,
    opponentSampleSize: 0,
    sameLevelSampleSize,
    directSampleSize,
    evidenceWeight,
    effectiveSampleSize: squaredWeight ? evidenceWeight ** 2 / squaredWeight : 0,
    expectedPoints: outcomes.reduce((s, o) => s + o.points * o.probability, 0),
    expectedOpponentPoints: outcomes.reduce((s, o) => s + o.opponentPoints * o.probability, 0),
    winProbability: outcomes.filter((o) => o.points > o.opponentPoints).reduce((s, o) => s + o.probability, 0),
  };
}

export function predictMatchup(
  player: PredictionPlayer | null | undefined,
  opponent: PredictionPlayer | null | undefined,
  rows: readonly ScoreObservation[] = [],
  {
    asOf = null,
    halfLifeDays = DEFAULT_HALF_LIFE_DAYS,
    priorWeight = PRIOR_WEIGHT,
    scorePrior = null,
    skillDistanceDecay = null,
    evidenceMultipliers = null,
  }: PredictionOptions = {},
) {
  if (!validSkill(player?.skill_level) || !validSkill(opponent?.skill_level)) {
    return null;
  }
  if (!validOptions({ asOf, halfLifeDays, priorWeight, skillDistanceDecay })) {
    return null;
  }
  if (scorePrior && !validScorePrior(scorePrior)) return null;
  const evidence = observations(
    { ...player, skill_level: player.skill_level },
    { ...opponent, skill_level: opponent.skill_level },
    rows,
    { asOf, halfLifeDays, skillDistanceDecay, evidenceMultipliers },
  );
  const weight = evidence.reduce((sum, item) => sum + item.weight, 0);
  const wins = evidence.reduce((sum, item) => sum + item.weight * Number(item.row.won), 0);
  const points = evidence.filter((item): item is WeightedObservation & { row: { points: number } } =>
    validPoints(item.row.points),
  );
  const pointWeight = points.reduce((sum, item) => sum + item.weight, 0);
  const pointTotal = points.reduce((sum, item) => sum + item.weight * item.row.points, 0);
  const conceded = evidence.filter((item): item is WeightedObservation & { row: { opponent_points: number } } =>
    validPoints(item.row.opponent_points),
  );
  const concededWeight = conceded.reduce((sum, item) => sum + item.weight, 0);
  const concededTotal = conceded.reduce((sum, item) => sum + item.weight * item.row.opponent_points, 0);
  const priorWin = scorePrior?.probabilities.slice(0, 3).reduce((sum, p) => sum + p, 0) ?? 0.5;
  const priorPoints = (side: number) =>
    scorePrior ? SCORE_PAIRS.reduce((sum, pair, i) => sum + pair[side] * scorePrior.probabilities[i], 0) : 1.5;
  return {
    winProbability: (priorWeight * priorWin + wins) / (priorWeight + weight),
    expectedPoints: (priorWeight * priorPoints(0) + pointTotal) / (priorWeight + pointWeight),
    expectedOpponentPoints: (priorWeight * priorPoints(1) + concededTotal) / (priorWeight + concededWeight),
    scoreDistribution: scoreDistribution(evidence, priorWeight, scorePrior),
    sampleSize: evidence.length,
    sameLevelMatches: evidence.filter((item) => item.sameLevel).length,
    headToHeadMatches: evidence.filter((item) => item.direct).length,
    pointsSampleSize: points.length,
    opponentPointsSampleSize: conceded.length,
    evidenceWeight: weight,
    effectiveSampleSize: weight ? weight ** 2 / evidence.reduce((sum, item) => sum + item.weight ** 2, 0) : 0,
    halfLifeDays: asOf == null ? null : halfLifeDays,
    contributingMatches: evidence.map(({ row, weight, baseWeight, recency, sameLevel }) => ({
      ...row,
      weight,
      baseWeight,
      recency,
      sameLevel,
    })),
    // Coverage labels, not calibrated statistical confidence intervals.
    coverage: coverageLabel(evidence),
  };
}

function validOptions({
  asOf,
  halfLifeDays,
  priorWeight,
  skillDistanceDecay,
}: Required<Pick<PredictionOptions, "asOf" | "halfLifeDays" | "priorWeight" | "skillDistanceDecay">>) {
  if (asOf != null && !Number.isFinite(asOf)) {
    return false;
  }
  if (halfLifeDays !== null && (!Number.isFinite(halfLifeDays) || halfLifeDays <= 0)) {
    return false;
  }
  if (!Number.isFinite(priorWeight) || priorWeight <= 0) {
    return false;
  }
  if (
    skillDistanceDecay !== null &&
    (!Number.isFinite(skillDistanceDecay) || skillDistanceDecay <= 0 || skillDistanceDecay > 1)
  ) {
    return false;
  }
  return true;
}

function validScorePrior(prior: HistoricalScorePrior) {
  return (
    prior.probabilities.length === SCORE_PAIRS.length &&
    prior.probabilities.every((p) => Number.isFinite(p) && p > 0) &&
    Math.abs(prior.probabilities.reduce((sum, p) => sum + p, 0) - 1) < 1e-9
  );
}
