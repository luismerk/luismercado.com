import type { EvidenceMap, PlayerId, RosterPlayer, SnapshotTeam } from "../types/apa.ts";
import { timestamp } from "../types/apa.ts";
import type { Lineup } from "./lineupCombinations.ts";
import { crossSessionEvidence } from "./historyEvidence.ts";

export type OpponentLineupWeights = {
  weights: number[];
  source: "historical" | "uniform";
  sampleSize: number;
};

export const OPPONENT_LINEUP_PRIOR_MATCHES = 12;
const HALF_LIFE_DAYS = 90;
const DAY_MS = 86_400_000;

type Appearance = { team: string; time: number; aliases: Set<string> };

/** Count a completed five-player match once; don't treat its five positions as five independent observations. */
export function historicalOpponentAppearances(
  teams: readonly SnapshotTeam[],
  history: EvidenceMap = {},
): Appearance[] {
  const { matchEntries } = crossSessionEvidence(teams, [], history);
  const matches = new Map<string, Map<string, Map<string, Set<string>>>>();
  for (const entry of matchEntries) {
    for (const row of entry.scores || []) {
      const time = timestamp(row.starts_at);
      if (!row.match_external_id || !Number.isFinite(time) || !row.team_external_id || !row.alias_external_id ||
          !Number.isInteger(row.match_position) || row.match_position! < 1 || row.match_position! > 5 ||
          row.points == null || row.opponent_points == null) continue;
      const key = JSON.stringify([row.match_external_id, time]);
      const match = matches.get(key) ?? new Map<string, Map<string, Set<string>>>();
      const side = match.get(row.team_external_id) ?? new Map<string, Set<string>>();
      const position = String(row.match_position);
      const aliases = side.get(position) ?? new Set<string>();
      aliases.add(row.alias_external_id);
      side.set(position, aliases);
      match.set(row.team_external_id, side);
      matches.set(key, match);
    }
  }
  const appearances: Appearance[] = [];
  for (const [key, sides] of matches) {
    const [, time] = JSON.parse(key) as [string, number];
    for (const [team, positions] of sides) {
      if (positions.size !== 5 || [...positions.values()].some((aliases) => aliases.size !== 1)) continue;
      const aliases = new Set([...positions.values()].map((ids) => [...ids][0]));
      if (aliases.size === 5) appearances.push({ team, time, aliases });
    }
  }
  return appearances;
}

/**
 * A smoothed recency-weighted, team-specific empirical frequency over legal current-roster combinations.
 * Only official alias IDs from finalized five-position matches are used; no appearance is inferred from
 * an aggregate win count. A uniform prior ensures all legal lineups remain possible.
 */
export function opponentLineupWeights(
  lineups: readonly Pick<Lineup, "player_ids">[],
  opponents: readonly (RosterPlayer & { id: PlayerId })[],
  appearances: readonly Appearance[],
  teamId: string | undefined,
  cutoff: number,
): OpponentLineupWeights {
  const uniform = Array.from({ length: lineups.length }, () => 1 / lineups.length);
  const fallback: OpponentLineupWeights = { weights: uniform, source: "uniform", sampleSize: 0 };
  if (!lineups.length || !teamId || !Number.isFinite(cutoff)) return fallback;
  const identities = new Map(opponents.map((opponent) => [opponent.id, opponent.alias_external_id]));
  const validLineups = lineups.map((lineup) => lineup.player_ids.map((id) => identities.get(id)));
  const counts = new Array<number>(lineups.length).fill(0);
  let sampleSize = 0;
  for (const appearance of appearances) {
    if (appearance.team !== teamId || appearance.time >= cutoff || appearance.time < cutoff - 365 * DAY_MS) continue;
    const index = validLineups.findIndex(
      (aliases) => aliases.every((alias) => alias && appearance.aliases.has(alias)),
    );
    if (index < 0) continue; // Different roster/session or a lineup no longer legal.
    const ageDays = (cutoff - appearance.time) / DAY_MS;
    counts[index] += Math.pow(0.5, ageDays / HALF_LIFE_DAYS);
    sampleSize++;
  }
  if (!sampleSize) return fallback;
  const observed = counts.reduce((sum, count) => sum + count, 0);
  // A twelve-match uniform pseudocount prevents single observations from dominating.
  const weights = counts.map((count, index) => (count + OPPONENT_LINEUP_PRIOR_MATCHES * uniform[index]) /
    (observed + OPPONENT_LINEUP_PRIOR_MATCHES));
  return { weights, source: "historical", sampleSize };
}
