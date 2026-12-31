import type { EvidenceMap, PlayerId, SnapshotTeam } from "../types/apa.ts";
import { isInteger } from "../types/apa.ts";

type Roster = { player_ids: readonly PlayerId[] };
export type RotationContext = { appearances: ReadonlyMap<PlayerId, number>; previousIds: readonly PlayerId[] };

export function sameRoster(a: readonly PlayerId[], b: readonly PlayerId[]) {
  return a.length === 5 && b.length === 5 && new Set(a).size === 5 && a.every((id) => b.includes(id));
}

// The candidate order is already strongest first for the selected strategy and
// evidence policy. Avoid consecutive identical rosters when possible, then
// minimize cumulative appearances among the players selected. Stable ties
// preserve the original statistical ranking.
export function selectRotationLineup<T extends Roster>(ranked: readonly T[], context: RotationContext) {
  const alternatives = ranked.filter((lineup) => !sameRoster(lineup.player_ids, context.previousIds));
  const pool = alternatives.length ? alternatives : ranked;
  const cost = (l: Roster) => l.player_ids.reduce<number>((sum, id) => sum + (context.appearances.get(id) ?? 0), 0);
  return pool.reduce<T | undefined>((best, lineup) => (!best || cost(lineup) < cost(best) ? lineup : best), undefined);
}

export function recordAppearances(counts: Map<PlayerId, number>, ids: readonly PlayerId[]) {
  for (const id of new Set(ids)) counts.set(id, (counts.get(id) ?? 0) + 1);
}

// The normalized official position is the source of completed-match appearances.
// Do not infer a player from a name, team score, a saved plan, or a missing position.
export function actualLineupIds(team: SnapshotTeam, matchId: string, history: EvidenceMap = {}): PlayerId[] {
  const positions = new Map<number, PlayerId | null>();
  for (const row of history[matchId]?.scores ?? []) {
    if (
      row.team_external_id !== team.external_id ||
      row.match_external_id !== matchId ||
      !isInteger(row.match_position) ||
      row.match_position < 1 ||
      row.match_position > 5
    )
      continue;
    const matches = team.players.filter((p) =>
      row.alias_external_id
        ? p.alias_external_id === row.alias_external_id
        : p.external_id && p.external_id === row.player_external_id,
    );
    const id = matches.length === 1 ? matches[0].external_id : null;
    if (!id) continue;
    if (positions.has(row.match_position) && positions.get(row.match_position) !== id) {
      positions.set(row.match_position, null);
    } else {
      positions.set(row.match_position, id);
    }
  }
  return [...new Set([...positions.values()].filter((id): id is PlayerId => id !== null))];
}
