import type { EvidenceMap, ScoreObservation } from "../types/apa.ts";
import type { PredictionPlayer } from "./matchupPrediction.ts";
import { scorePriorPopulation, EMPIRICAL_PRIOR_WEIGHT } from "./skillScorePrior.ts";
import { predictTwoSided } from "./twoSidedPrediction.ts";

// Single production model configuration, shared by planning and replay.
export function currentMatchupModel(history: EvidenceMap = {}) {
  const priorFor = scorePriorPopulation(history);
  return (
    player: PredictionPlayer,
    opponent: PredictionPlayer,
    ownRows: readonly ScoreObservation[] | undefined,
    opponentRows: readonly ScoreObservation[] | undefined,
    asOf: number,
  ) => {
    const scorePrior = priorFor(player, opponent, asOf);
    return predictTwoSided(
      player,
      opponent,
      { ownRows, opponentRows },
      {
        asOf,
        ...(scorePrior ? { scorePrior, priorWeight: EMPIRICAL_PRIOR_WEIGHT } : {}),
      },
    );
  };
}
