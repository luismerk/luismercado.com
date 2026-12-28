import type { EvidenceMap, ScoreObservation, ExternalId } from "../types/apa.ts";
import { isInteger } from "../types/apa.ts";

export interface TeamResult {
  points: number;
  against: number;
  outcome: "W" | "L" | "T";
}

export function summarizeResults(rows: readonly TeamResult[]) {
  const played = rows.length;
  const points = rows.reduce((s, r) => s + r.points, 0);
  const against = rows.reduce((s, r) => s + r.against, 0);
  return {
    played,
    points,
    against,
    wins: rows.filter((r) => r.outcome === "W").length,
    losses: rows.filter((r) => r.outcome === "L").length,
    ties: rows.filter((r) => r.outcome === "T").length,
    average: played ? points / played : null,
  };
}
export function skillBreakdown(evidence: EvidenceMap | null | undefined, teamId: ExternalId) {
  const rows = Object.values(evidence || {})
    .flatMap((group) => group.scores || [])
    .filter(
      (r): r is ScoreObservation & { match_position: number; skill_level: number; points: number; won: boolean } =>
        r.team_external_id === teamId &&
        Boolean(r.match_external_id) &&
        isInteger(r.match_position) &&
        r.match_position >= 1 &&
        r.match_position <= 5 &&
        isInteger(r.skill_level) &&
        r.skill_level >= 2 &&
        r.skill_level <= 7 &&
        typeof r.won === "boolean" &&
        isInteger(r.points) &&
        r.points >= 0 &&
        r.points <= 3,
    );
  const unique = [...new Map(rows.map((r) => [r.match_external_id + ":" + r.match_position, r])).values()];
  return [2, 3, 4, 5, 6, 7]
    .map((level) => {
      const matches = unique.filter((r) => r.skill_level === level);
      return {
        level,
        played: matches.length,
        wins: matches.filter((r) => r.won).length,
        points: matches.reduce((s, r) => s + r.points, 0),
      };
    })
    .filter((r) => r.played);
}
