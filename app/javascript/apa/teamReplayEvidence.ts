import type { EvidenceMap, ScoreObservation } from "../types/apa.ts";
import { isInteger, timestamp } from "../types/apa.ts";
import { SCORE_PAIRS } from "./matchupPrediction.ts";

type Position = ScoreObservation & {
  match_external_id: string;
  match_position: number;
  team_external_id: string;
  opponent_team_external_id: string;
  alias_external_id: string;
  opponent_alias_external_id: string;
  skill_level: number;
  opponent_skill_level: number;
  points: number;
  opponent_points: number;
  starts_at: string;
  won: boolean;
};

function validPosition(row: ScoreObservation): row is Position {
  return !!(
    row.match_external_id &&
    row.external_id &&
    row.starts_at &&
    Number.isFinite(timestamp(row.starts_at)) &&
    isInteger(row.match_position) &&
    row.match_position >= 1 &&
    row.match_position <= 5 &&
    row.team_external_id &&
    row.opponent_team_external_id &&
    row.team_external_id !== row.opponent_team_external_id &&
    row.alias_external_id &&
    row.opponent_alias_external_id &&
    row.alias_external_id !== row.opponent_alias_external_id &&
    isInteger(row.skill_level) &&
    row.skill_level >= 2 &&
    row.skill_level <= 7 &&
    isInteger(row.opponent_skill_level) &&
    row.opponent_skill_level >= 2 &&
    row.opponent_skill_level <= 7 &&
    SCORE_PAIRS.some(([a, b]) => row.points === a && row.opponent_points === b && row.won === a > b)
  );
}

function reverse(row: Position): Position {
  return {
    ...row,
    external_id: row.external_id + ":reverse",
    team_external_id: row.opponent_team_external_id,
    opponent_team_external_id: row.team_external_id,
    alias_external_id: row.opponent_alias_external_id,
    opponent_alias_external_id: row.alias_external_id,
    player_external_id: row.opponent_external_id,
    opponent_external_id: row.player_external_id,
    skill_level: row.opponent_skill_level,
    opponent_skill_level: row.skill_level,
    points: row.opponent_points,
    opponent_points: row.points,
    won: !row.won,
  };
}
function signature(row: Position) {
  return JSON.stringify([
    row.team_external_id,
    row.opponent_team_external_id,
    row.alias_external_id,
    row.opponent_alias_external_id,
    row.skill_level,
    row.opponent_skill_level,
    row.points,
    row.opponent_points,
    timestamp(row.starts_at),
  ]);
}

function canonicalRows(history: EvidenceMap, now: number) {
  const matches = new Map<string, Map<number, Position | null>>();
  for (const entry of Object.values(history)) {
    for (const row of entry.scores ?? []) {
      if (!validPosition(row) || timestamp(row.starts_at) >= now) continue;
      const canonical = row.team_external_id < row.opponent_team_external_id ? row : reverse(row);
      const match = matches.get(row.match_external_id) ?? new Map<number, Position | null>();
      const previous = match.get(row.match_position);
      if (!match.has(row.match_position)) match.set(row.match_position, canonical);
      else if (!previous || signature(previous) !== signature(canonical)) match.set(row.match_position, null);
      matches.set(row.match_external_id, match);
    }
  }
  return matches;
}

export function teamReplayEvidence(history: EvidenceMap, now: number) {
  const matches = canonicalRows(history, now);
  const normalized: EvidenceMap = {};
  const byAlias = new Map<string, Position[]>();
  const complete: { id: string; time: number; positions: Position[] }[] = [];
  let excluded = 0;
  for (const [id, positions] of matches) {
    const rows = [...positions.values()].filter((row): row is Position => row !== null);
    const first = rows[0];
    // Coherent team and time across all positions; contradictory positions
    // disqualify the team result but not other valid historical positions.
    const coherent = rows.every(
      (row) =>
        row.team_external_id === first.team_external_id &&
        row.opponent_team_external_id === first.opponent_team_external_id &&
        timestamp(row.starts_at) === timestamp(first.starts_at),
    );
    if (!coherent) {
      excluded++;
      continue;
    }
    const perspectives = rows.flatMap((row) => [row, reverse(row)]);
    normalized[id] = { scores: perspectives };
    for (const row of perspectives) {
      const existing = byAlias.get(row.alias_external_id) ?? [];
      existing.push(row);
      byAlias.set(row.alias_external_id, existing);
    }
    if (rows.length !== 5 || new Set(perspectives.map((row) => row.alias_external_id)).size !== 10) {
      excluded++;
      continue;
    }
    complete.push({
      id,
      time: timestamp(first.starts_at),
      positions: rows.sort((a, b) => a.match_position - b.match_position),
    });
  }
  complete.sort((a, b) => a.time - b.time || a.id.localeCompare(b.id));
  return { complete, excluded, normalized, byAlias };
}
