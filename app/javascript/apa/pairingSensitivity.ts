import { convolveScores, neutral, summarizeScores } from "./lineupProjection";
import type { ProjectionPrediction } from "./lineupProjection";

export function pairingSensitivity(predictions: readonly (ProjectionPrediction | null | undefined)[], factor: number) {
  const distributions = predictions.map((prediction) => reweightPrior(prediction, factor));
  if (distributions.some((d) => d === null)) return null;
  return summarizeScores(convolveScores(distributions.filter((d) => d !== null)), 1);
}

export function evidenceSensitivity(
  predictions: readonly (ProjectionPrediction | null | undefined)[],
  mode: "recency" | "opponent",
  factor: number,
) {
  const distributions = predictions.map((prediction) => reweightEvidence(prediction, mode, factor));
  if (distributions.some((d) => d === null)) return null;
  return summarizeScores(convolveScores(distributions.filter((d) => d !== null)), 1);
}

export function reweightEvidence(
  prediction: ProjectionPrediction | null | undefined,
  mode: "recency" | "opponent",
  factor: number,
) {
  const d = prediction?.scoreDistribution;
  if (!d) return neutral;
  if (d.priorWeight == null || !prediction?.contributingMatches) return null;
  const prior = d.priorWeight;
  const probabilities = d.historicalPrior?.probabilities ?? neutral.map((o) => o.probability);
  const counts = probabilities.map((p) => p * prior);
  for (const row of prediction.contributingMatches) {
    const index = d.outcomes.findIndex(
      (o) =>
        o.points === row.points && o.opponentPoints === row.opponent_points && row.won === o.points > o.opponentPoints,
    );
    if (index < 0) continue;
    const multiplier =
      mode === "recency" ? row.recency ** (1 / factor - 1) : row.evidencePerspective === "opponent" ? factor : 1;
    counts[index] += row.weight * multiplier;
  }
  const total = counts.reduce((sum, count) => sum + count, 0);
  return d.outcomes.map((o, i) => ({ ...o, probability: counts[i] / total }));
}

export function reweightPrior(prediction: ProjectionPrediction | null | undefined, factor: number) {
  const d = prediction?.scoreDistribution;
  if (!d) return neutral;
  const prior = d.priorWeight;
  const evidence = d.evidenceWeight;
  if (prior == null || evidence == null || prior <= 0 || evidence < 0) return null;
  const priorProbabilities = d.historicalPrior?.probabilities ?? neutral.map((o) => o.probability);
  return d.outcomes.map((o, i) => ({
    ...o,
    probability:
      (o.probability * (prior + evidence) + (factor - 1) * prior * priorProbabilities[i]) /
      (factor * prior + evidence),
  }));
}
