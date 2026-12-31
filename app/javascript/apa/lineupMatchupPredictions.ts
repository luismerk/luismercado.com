import type { EvidenceMap, RosterPlayer, ScheduleMatch, SnapshotTeam } from "../types/apa.ts";
import { timestamp } from "../types/apa.ts";
import { crossSessionEvidence } from "./historyEvidence.ts";
import { currentMatchupModel } from "./currentMatchupModel.ts";

// Keep the planner, weekly outlook, and detailed matrix on exactly the same
// identity-resolved evidence and cutoff. Object keys avoid collisions between
// our lineup IDs and the opponent's temporary numeric lineup IDs.
export function lineupMatchupPredictor({
  teams,
  players,
  opponents,
  normalizedHistory,
  match,
  asOf: captureCutoff,
}: {
  teams: readonly SnapshotTeam[];
  players: readonly RosterPlayer[];
  opponents: readonly RosterPlayer[];
  normalizedHistory?: EvidenceMap;
  match?: ScheduleMatch;
  asOf?: number;
}) {
  const { entries } = crossSessionEvidence(teams, [...players, ...opponents], normalizedHistory);
  const histories = new Map<RosterPlayer, (typeof entries)[number]["history"]>(
    entries.map(({ player, history }) => [player, history]),
  );
  const cutoff = timestamp(match?.starts_at);
  const now = captureCutoff ?? Date.now();
  const asOf = Number.isFinite(cutoff) ? Math.min(cutoff, now) : now;

  const predict = currentMatchupModel(normalizedHistory);
  return (player: RosterPlayer, opponent: RosterPlayer) =>
    predict(player, opponent, histories.get(player)?.scores, histories.get(opponent)?.scores, asOf);
}
