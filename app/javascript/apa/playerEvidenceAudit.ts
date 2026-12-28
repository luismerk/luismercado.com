import type { EvidenceMap, SnapshotTeam, RosterPlayer } from "../types/apa.ts";
import { isInteger, timestamp } from "../types/apa.ts";

export interface AuditPlayer {
  alias: string;
  name?: string | null;
  total: number;
  bySkill: Record<string, number>;
  byPair: Record<string, number>;
  first: number | null;
  last: number | null;
  roster: { team: string; skill?: number | null; relevant: number | null }[];
}

export function auditPlayerEvidence(
  history: EvidenceMap | null | undefined,
  roster: readonly Pick<SnapshotTeam, "name" | "players">[] = [],
  storedPlayers: readonly RosterPlayer[] = [],
) {
  const players = new Map<string, AuditPlayer>();
  const ensure = (alias: string, name?: string | null): AuditPlayer => {
    const existing = players.get(alias);
    if (existing) {
      return existing;
    }
    const player: AuditPlayer = { alias, name, total: 0, bySkill: {}, byPair: {}, first: null, last: null, roster: [] };
    players.set(alias, player);
    return player;
  };
  for (const p of storedPlayers) {
    if (p.alias_external_id) {
      ensure(p.alias_external_id, p.name);
    }
  }
  collectObservations(history, ensure);
  for (const team of roster) {
    for (const row of team.players || []) {
      if (!row.alias_external_id) {
        continue;
      }
      const p = ensure(row.alias_external_id, row.name);
      const skill = row.skill_level;
      p.roster.push({
        team: team.name,
        skill,
        relevant: isInteger(skill) && skill >= 2 && skill <= 7 ? p.bySkill[skill] || 0 : null,
      });
    }
  }
  return [...players.values()].sort(
    (a, b) =>
      a.total - b.total ||
      String(a.name).localeCompare(String(b.name)) ||
      String(a.alias).localeCompare(String(b.alias)),
  );
}

function collectObservations(
  history: EvidenceMap | null | undefined,
  ensure: (alias: string, name?: string | null) => AuditPlayer,
) {
  const seen = new Set();
  for (const entry of Object.values(history || {})) {
    for (const row of entry.scores || []) {
      if (!row.alias_external_id || !row.match_external_id || row.match_position == null) {
        continue;
      }
      const key = JSON.stringify([row.alias_external_id, row.match_external_id, row.match_position]);
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      const p = ensure(row.alias_external_id, row.player_name);
      p.total++;
      p.bySkill[String(row.skill_level)] = (p.bySkill[String(row.skill_level)] || 0) + 1;
      const pair = JSON.stringify([row.skill_level, row.opponent_skill_level]);
      p.byPair[pair] = (p.byPair[pair] || 0) + 1;
      const date = timestamp(row.starts_at);
      if (Number.isFinite(date)) {
        p.first = p.first === null ? date : Math.min(p.first, date);
        p.last = p.last === null ? date : Math.max(p.last, date);
      }
    }
  }
}
