import type { EvidenceMap, ScoreOutcome } from "../types/apa.ts";
import { currentMatchupModel } from "./currentMatchupModel.ts";
import { predictTwoSided } from "./twoSidedPrediction.ts";
import { convolveScores, summarizeScores, neutral } from "./lineupProjection.ts";
import { teamReplayEvidence } from "./teamReplayEvidence.ts";
import { pairedBootstrap } from "./pairedBootstrap.ts";
import type { PairedLoss } from "./pairedBootstrap.ts";

export const MAX_REPLAY_MATCHES = 200;
function metrics() {
  return {
    count: 0,
    scoreLoss: 0,
    winBrier: 0,
    outcomeBrier: 0,
    pointsMAE: 0,
    exactScore: 0,
    losses: [] as PairedLoss[],
    bins: Array.from({ length: 10 }, (_, i) => ({
      lower: i * 10,
      upper: (i + 1) * 10,
      count: 0,
      predicted: 0,
      actual: 0,
    })),
  };
}
function record(
  m: ReturnType<typeof metrics>,
  id: string,
  distributions: readonly (readonly ScoreOutcome[])[],
  own: number,
  other: number,
) {
  const scores = convolveScores(distributions);
  const summary = summarizeScores(scores, 1);
  const won = Number(own > other);
  const tied = Number(own === other);
  const lost = Number(own < other);
  const loss = -Math.log(Math.max(1e-15, scores[own * 16 + other]));
  m.count++;
  m.scoreLoss += loss;
  m.losses.push({ id, cluster: id, loss });
  m.winBrier += ((summary.winProbability - won) ** 2 + (summary.lossProbability - lost) ** 2) / 2;
  m.outcomeBrier +=
    ((summary.winProbability - won) ** 2 +
      (summary.tieProbability - tied) ** 2 +
      (summary.lossProbability - lost) ** 2) /
    3;
  m.pointsMAE += (Math.abs(summary.expectedPoints - own) + Math.abs(summary.expectedOpponentPoints - other)) / 2;
  m.exactScore += summary.mostLikelyScores.some(([a, b]) => a === own && b === other)
    ? 1 / summary.mostLikelyScores.length
    : 0;
  for (const [probability, observed] of [
    [summary.winProbability, won],
    [summary.lossProbability, lost],
  ]) {
    const bin = m.bins[Math.min(9, Math.floor(probability * 10))];
    bin.count++;
    bin.predicted += probability;
    bin.actual += observed;
  }
}
function finish(m: ReturnType<typeof metrics>) {
  const average = (n: number) => (m.count ? n / m.count : null);
  return {
    count: m.count,
    scoreLoss: average(m.scoreLoss),
    winBrier: average(m.winBrier),
    outcomeBrier: average(m.outcomeBrier),
    pointsMAE: average(m.pointsMAE),
    exactScore: average(m.exactScore),
    bins: m.bins.map((b) => ({
      ...b,
      predicted: b.count ? b.predicted / b.count : null,
      actual: b.count ? b.actual / b.count : null,
    })),
  };
}

// Actual historical pairings only. Future and same-start positions never enter
// the prediction. No tuning or re-ranking from the evaluation cohort.
export function replayTeamPredictions(
  history: EvidenceMap,
  { now = Date.now(), after }: { now?: number; after?: number } = {},
) {
  const evidence = teamReplayEvidence(history, now);
  const eligible = evidence.complete.filter((match) => after == null || match.time > after);
  const cohort = eligible.slice(-MAX_REPLAY_MATCHES);
  const current = currentMatchupModel(evidence.normalized);
  const baseline = metrics();
  const uniform = metrics();
  const production = metrics();
  let ownCovered = 0;
  let bothCovered = 0;
  let positions = 0;
  for (const match of cohort) {
    const prod: ScoreOutcome[][] = [];
    const old: ScoreOutcome[][] = [];
    let own = 0,
      other = 0;
    for (const row of match.positions) {
      const player = { skill_level: row.skill_level, alias_external_id: row.alias_external_id };
      const opponent = { skill_level: row.opponent_skill_level, alias_external_id: row.opponent_alias_external_id };
      const ownRows = evidence.byAlias.get(row.alias_external_id);
      const opponentRows = evidence.byAlias.get(row.opponent_alias_external_id);
      const prediction = current(player, opponent, ownRows, opponentRows, match.time)!;
      const uniformPrediction = predictTwoSided(player, opponent, { ownRows, opponentRows }, { asOf: match.time })!;
      prod.push(prediction.scoreDistribution.outcomes);
      old.push(uniformPrediction.scoreDistribution.outcomes);
      own += row.points;
      other += row.opponent_points;
      positions++;
      if (prediction.scoreDistribution.ownSampleSize > 0) ownCovered++;
      if (prediction.scoreDistribution.ownSampleSize > 0 && prediction.scoreDistribution.opponentSampleSize > 0)
        bothCovered++;
    }
    record(production, match.id, prod, own, other);
    record(uniform, match.id, old, own, other);
    record(
      baseline,
      match.id,
      match.positions.map(() => neutral),
      own,
      other,
    );
  }
  return {
    available: eligible.length,
    excluded: evidence.excluded,
    count: cohort.length,
    first: cohort[0]?.time,
    last: cohort.at(-1)?.time,
    positions,
    ownCovered,
    bothCovered,
    models: [
      { name: "Neutral", ...finish(baseline) },
      { name: "Two-sided uniform prior", ...finish(uniform) },
      { name: "Current skill-conditioned model", ...finish(production) },
    ],
    interval: pairedBootstrap(uniform.losses, production.losses),
  };
}
