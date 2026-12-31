import type { EvidenceMap, ScheduleMatch, SnapshotTeam, ScoreOutcome } from "../types/apa.ts";
import { lineupPlanningModel } from "./lineupPlanningModel.ts";
import { planningPlayer } from "./lineupCombinations.ts";
import { convolveScores, summarizeScores } from "./lineupProjection.ts";

export const FORECAST_MODEL_VERSION = "two-sided-empirical-v3-objective-ranking";

export type ForecastInput = {
  teams: SnapshotTeam[];
  team: SnapshotTeam;
  match: ScheduleMatch;
  normalizedHistory: EvidenceMap;
  asOf: number;
  strategy: string;
  allowConditional: boolean;
  unavailable: string[];
  required: string[];
};

function serializeOutcome({ points, opponentPoints, probability }: ScoreOutcome) {
  return { points, opponent_points: opponentPoints, probability };
}

export function prospectiveForecast(input: ForecastInput) {
  const players = input.team.players.map((player, id) => planningPlayer({ ...player, id: player.external_id || id }));
  const model = lineupPlanningModel({ ...input, players, preferred: [] });
  const lineup = model.recommended;
  const pairing = lineup?.projection.optimalPairing;
  if (!lineup || !pairing) return null;
  const matchups = lineup.player_ids.map((id, index) => {
    const own = model.playerById.get(id);
    const opponentId = pairing.opponentIds[index];
    const opponent = model.opponents.find((player) => player.id === opponentId);
    const distribution =
      typeof opponentId === "number" ? model.predictions.get(id)?.get(opponentId)?.scoreDistribution : null;
    if (!own?.alias_external_id || !opponent?.alias_external_id || !distribution) return null;
    return {
      own_alias_external_id: own.alias_external_id,
      opponent_alias_external_id: opponent.alias_external_id,
      own_skill_level: own.skill_level,
      opponent_skill_level: opponent.skill_level,
      own_sample_size: distribution.ownSampleSize ?? 0,
      opponent_sample_size: distribution.opponentSampleSize ?? 0,
      score_distribution: distribution.outcomes.map(serializeOutcome),
    };
  });
  if (matchups.some((pair) => !pair)) return null;
  const rows = matchups.filter((pair) => pair !== null);
  const aliases = rows.flatMap((pair) => [pair.own_alias_external_id, pair.opponent_alias_external_id]);
  if (new Set(aliases).size !== 10) return null;
  const scores = convolveScores(
    rows.map((pair) =>
      pair.score_distribution.map((outcome) => ({
        points: outcome.points,
        opponentPoints: outcome.opponent_points,
        probability: outcome.probability,
      })),
    ),
  );
  const summary = summarizeScores(scores, 1);
  return {
    model_version: FORECAST_MODEL_VERSION,
    matchups: rows,
    score_distribution: Array.from(scores).flatMap((probability, index) =>
      probability > 0 ? [serializeOutcome({ points: index >> 4, opponentPoints: index & 15, probability })] : [],
    ),
    win_probability: summary.winProbability,
    tie_probability: summary.tieProbability,
    loss_probability: summary.lossProbability,
  };
}
