import type { IdentifiedTeam, PlayerMatchCounts, RosterPlayer } from "../types/apa.ts";
import { isInteger } from "../types/apa.ts";

export type PlayerMetrics =
  | { played: null; won: null; lost: null; winRate: null }
  | { played: number; won: number; lost: number; winRate: number | null };
export type PlayerSortField = "name" | "skill_level" | keyof PlayerMetrics;

// Do not interpret missing data as zero or combine independent roster observations.
export function playerMatchMetrics(player: PlayerMatchCounts): PlayerMetrics {
  const played = player.matches_played;
  const won = player.matches_won;
  if (!isInteger(played) || !isInteger(won) || played < 0 || won < 0 || won > played) {
    return { played: null, won: null, lost: null, winRate: null };
  }
  return { played, won, lost: played - won, winRate: played > 0 ? (100 * won) / played : null };
}

export function selectSnapshotTeam<T extends IdentifiedTeam & { in_latest_sync?: boolean }>(
  teams: readonly T[],
  id: string,
): T | undefined {
  return teams.find((team) => team.external_id === id) || teams.find((team) => team.in_latest_sync) || teams[0];
}

export function sortPlayers<T extends Pick<RosterPlayer, "name" | "skill_level"> & PlayerMatchCounts>(
  players: readonly T[],
  field: PlayerSortField,
) {
  const value = (player: T) =>
    field === "name" || field === "skill_level" ? player[field] : playerMatchMetrics(player)[field];
  return [...players].sort((a, b) => {
    const x = value(a);
    const y = value(b);
    if (x == null && y != null) {
      return 1;
    }
    if (y == null && x != null) {
      return -1;
    }
    if (x != null && y != null) {
      const order = field === "name" ? String(x).localeCompare(String(y)) : Number(y) - Number(x);
      if (order) {
        return order;
      }
    }
    return a.name.localeCompare(b.name);
  });
}
