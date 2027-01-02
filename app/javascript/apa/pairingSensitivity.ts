import { convolveScores, neutral, summarizeScores } from "./lineupProjection";
import type { ProjectionPrediction } from "./lineupProjection";

export function pairingSensitivity(predictions: readonly (ProjectionPrediction | null | undefined)[], factor: number) {
  const distributions = predictions.map((prediction) => {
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
  });
  if (distributions.some((d) => d === null)) return null;
  return summarizeScores(convolveScores(distributions.filter((d) => d !== null)), 1);
}
