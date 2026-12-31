import type { SnapshotTeam, ScheduleMatch, EvidenceMap, PlayerId, LineupPlayer } from "../types/apa.ts";
import type { Lineup } from "./lineupCombinations.ts";
import type { ProjectedLineup } from "./lineupProjection.ts";
import { projectLineups, compareMatchups, rankOptimalLineups } from "./lineupProjection.ts";
import { lineupMatchupPredictor } from "./lineupMatchupPredictions.ts";
import { filterLineups, lineupCombinations, knownSkill, planningPlayer } from "./lineupCombinations.ts";
import { sameRoster, selectRotationLineup } from "./sessionRotation.ts";
import type { RotationContext } from "./sessionRotation.ts";

export const DEFAULT_LINEUP_STRATEGY = "points";
export const strategyLabels: Record<string, string> = {
  points: "Highest projected points",
  margin: "Highest projected margin",
  win: "Highest win probability",
  loss: "Lowest loss probability",
  safe: "Best worst-case margin",
  upside: "Highest winning upside",
};

export function validLineupStrategy(value: string | null) {
  return value && Object.hasOwn(strategyLabels, value) ? value : DEFAULT_LINEUP_STRATEGY;
}

export function lineupPlanningModel({
  team,
  match,
  teams,
  normalizedHistory,
  players,
  unavailable,
  required,
  strategy,
  preferred,
  allowConditional = false,
  rotationContext,
  rotationLineupIds = [],
  asOf,
}: {
  team: SnapshotTeam;
  match?: ScheduleMatch;
  teams?: readonly SnapshotTeam[];
  normalizedHistory?: EvidenceMap;
  allowConditional?: boolean;
  rotationContext?: RotationContext;
  rotationLineupIds?: readonly PlayerId[];
  asOf?: number;
  players: LineupPlayer[];
  unavailable: PlayerId[];
  required: PlayerId[];
  strategy: string;
  preferred: PlayerId[];
}) {
  const playerById = new Map(players.map((player) => [player.id, player]));
  const legal = filterLineups(players, unavailable, required);
  const side = match && [match.home, match.away].find((entry) => entry && entry.external_id !== team.external_id);
  const opponents = ((side && team.opponent_rosters?.[side.external_id]?.players) || [])
    .map(planningPlayer)
    .filter(knownSkill)
    .map((player, id) => ({ ...player, id }));
  const forecastLegal = allowConditional
    ? legal
    : legal.filter((lineup) => lineup.player_ids.every((id) => !playerById.get(id)?.provisional_skill));
  const opposingLineups = lineupCombinations(
    allowConditional ? opponents : opponents.filter((o) => !o.provisional_skill),
  );
  const predict = lineupMatchupPredictor({
    teams: teams || [team],
    players,
    opponents,
    normalizedHistory,
    match,
    asOf,
  });
  const predictions = new Map(
    players
      .filter(knownSkill)
      .map((player) => [player.id, new Map(opponents.map((other) => [other.id, predict(player, other)]))]),
  );
  const hasEvidence = [...predictions.values()].some((row) =>
    [...row.values()].some((p) => (p?.scoreDistribution?.sampleSize ?? 0) > 0),
  );
  const candidates: (Lineup | ProjectedLineup<Lineup>)[] = hasEvidence
    ? projectLineups(forecastLegal, opposingLineups, predictions, strategy)
    : legal;
  const projectedCandidates = candidates.filter(
    (l): l is ProjectedLineup<Lineup> => "projection" in l && l.projection.bestPairing != null,
  );
  // Rank both pages by the same evidence-backed conditional pairing.
  // Legal but entirely prior-only lineups remain selectable, never recommended.
  const eligible = rankOptimalLineups(projectedCandidates, strategy);
  // Known skill plus personal results are stronger support than opponent-only history.
  // Within each personal-evidence tier, retain the selected statistical objective.
  const ranked = allowConditional
    ? eligible
    : eligible
        .filter((l) => l.projection.optimalPairing!.ownCoverage > 0)
        .sort((a, b) => b.projection.optimalPairing!.ownCoverage - a.projection.optimalPairing!.ownCoverage);
  const blockedByEvidence =
    !allowConditional &&
    legal.length > 0 &&
    (!forecastLegal.length ||
      (opponents.length >= 5 && !opposingLineups.length) ||
      (eligible.length > 0 && !ranked.length));
  const rotationEligible =
    allowConditional || !ranked.length
      ? ranked
      : ranked.filter(
          (l) => l.projection.optimalPairing!.ownCoverage === ranked[0].projection.optimalPairing!.ownCoverage,
        );
  const rotationChoice = rotationContext
    ? selectRotationLineup(rotationEligible, rotationContext)
    : rotationEligible.find((l) => sameRoster(l.player_ids, rotationLineupIds));
  const recommended = rotationChoice ?? ranked[0];
  const recommendedFirst = rotationChoice ? [rotationChoice, ...ranked.filter((l) => l !== rotationChoice)] : ranked;
  const rankedKeys = new Set(ranked.map((lineup) => JSON.stringify(lineup.player_ids)));
  const orderedCandidates = ranked.length
    ? [...recommendedFirst, ...legal.filter((lineup) => !rankedKeys.has(JSON.stringify(lineup.player_ids)))]
    : legal;
  const projected = ranked.length > 0;
  const rotationApplied = rotationChoice !== undefined;
  const rotationRepeated = !!(
    rotationContext &&
    rotationChoice &&
    sameRoster(rotationChoice.player_ids, rotationContext.previousIds)
  );
  const favored = ranked.filter((l) => {
    const pairing = l.projection.optimalPairing!;
    return pairing.score - pairing.opponentScore > 1e-9;
  }).length;
  const bestAverage = projected ? ranked.reduce((a, b) => (a.projection.margin >= b.projection.margin ? a : b)) : null;
  const pathToVictory = projected
    ? ranked.reduce((a, b) => (a.projection.bestMargin >= b.projection.bestMargin ? a : b))
    : null;
  const selectedRank = orderedCandidates.findIndex(
    (lineup) => preferred.length === 5 && lineup.player_ids.every((id) => preferred.includes(id)),
  );
  const matchupSuggestions = players
    .filter((player) => knownSkill(player) && !unavailable.includes(player.id))
    .map((player) => ({
      player,
      options: opponents
        .map((other) => ({ other, p: predictions.get(player.id)?.get(other.id) }))
        .filter(({ p }) => (p?.scoreDistribution?.sampleSize ?? 0) > 0)
        .map((option) => ({ ...option, sameLevel: option.p?.scoreDistribution?.sameLevelSampleSize ?? 0 }))
        .sort(compareMatchups),
    }));
  const available = players.filter((player) => knownSkill(player) && !unavailable.includes(player.id)).length;

  return {
    playerById,
    opponents,
    opposingLineups,
    predictions,
    candidates: orderedCandidates,
    projected,
    blockedByEvidence,
    rotationApplied,
    rotationRepeated,
    recommended,
    favored,
    bestAverage,
    pathToVictory,
    strategyLabels,
    selectedRank,
    matchupSuggestions,
    available,
  };
}
