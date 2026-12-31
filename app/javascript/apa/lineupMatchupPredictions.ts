import type { EvidenceMap, RosterPlayer, ScheduleMatch, SnapshotTeam } from "../types/apa.ts";
import { timestamp } from "../types/apa.ts";
import { crossSessionEvidence } from "./historyEvidence";
import { scorePriorPopulation, EMPIRICAL_PRIOR_WEIGHT } from "./skillScorePrior";
import { predictTwoSided } from "./twoSidedPrediction";

// Keep the planner, weekly outlook, and detailed matrix on exactly the same
// identity-resolved evidence and cutoff. Object keys avoid collisions between
// our lineup IDs and the opponent's temporary numeric lineup IDs.
export function lineupMatchupPredictor({
  teams,
  players,
  opponents,
  normalizedHistory,
  match,
}: {
  teams: readonly SnapshotTeam[];
  players: readonly RosterPlayer[];
  opponents: readonly RosterPlayer[];
  normalizedHistory?: EvidenceMap;
  match?: ScheduleMatch;
}) {
  const { entries } = crossSessionEvidence(teams, [...players, ...opponents], normalizedHistory);
  const histories = new Map<RosterPlayer, (typeof entries)[number]["history"]>(
    entries.map(({ player, history }) => [player, history]),
  );
  const cutoff = timestamp(match?.starts_at);
  const now = Date.now();
  const asOf = Number.isFinite(cutoff) ? Math.min(cutoff, now) : now;

  const priorFor = scorePriorPopulation(normalizedHistory);
  return (player: RosterPlayer, opponent: RosterPlayer) => {
    const scorePrior = priorFor(player, opponent, asOf);
    return predictTwoSided(
      player,
      opponent,
      { ownRows: histories.get(player)?.scores, opponentRows: histories.get(opponent)?.scores },
      { asOf, ...(scorePrior ? { scorePrior, priorWeight: EMPIRICAL_PRIOR_WEIGHT } : {}) },
    );
  };
}
