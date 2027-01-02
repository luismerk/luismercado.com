import type { Lineup } from "./lineupCombinations";
import type { PredictionMatrix, ProjectedLineup, ProjectionPrediction } from "./lineupProjection";
import { projectLineups, rankOptimalLineups } from "./lineupProjection";
import { reweightEvidence, reweightPrior } from "./pairingSensitivity";

export type SensitivityAssumption = { mode: "prior" | "recency" | "opponent"; factor: number };

export function reweightMatrix(
  predictions: PredictionMatrix,
  assumption: SensitivityAssumption,
): PredictionMatrix | null {
  if (assumption.factor === 1) return predictions;
  const matrix = new Map();
  for (const [id, row] of predictions) {
    const next = new Map();
    for (const [opponent, prediction] of row) {
      const adjusted = reweightPrediction(prediction, assumption);
      if (adjusted === undefined) return null;
      next.set(opponent, adjusted);
    }
    matrix.set(id, next);
  }
  return matrix;
}

function reweightPrediction(prediction: ProjectionPrediction | null, { mode, factor }: SensitivityAssumption) {
  if (!prediction?.scoreDistribution) return prediction;
  const outcomes = mode === "prior" ? reweightPrior(prediction, factor) : reweightEvidence(prediction, mode, factor);
  if (!outcomes || outcomes.some((outcome) => !Number.isFinite(outcome.probability) || outcome.probability < 0)) {
    return undefined;
  }
  return { ...prediction, scoreDistribution: { ...prediction.scoreDistribution, outcomes } };
}

export function rerankScenario({
  lineups,
  opponentLineups,
  predictions,
  strategy,
  weighting,
  allowConditional,
  assumption,
}: {
  lineups: Lineup[];
  opponentLineups: Parameters<typeof projectLineups>[1];
  predictions: PredictionMatrix;
  strategy: string;
  weighting: Parameters<typeof projectLineups>[4];
  allowConditional: boolean;
  assumption: SensitivityAssumption;
}) {
  const matrix = reweightMatrix(predictions, assumption);
  if (!matrix) return null;
  const projected = projectLineups(lineups, opponentLineups, matrix, strategy, weighting).filter(
    (lineup): lineup is ProjectedLineup<Lineup> => "projection" in lineup,
  );
  const ranked = rankOptimalLineups(projected, strategy);
  return allowConditional ? ranked : ranked.filter((lineup) => lineup.projection.optimalPairing!.ownCoverage > 0);
}
