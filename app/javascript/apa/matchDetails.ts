import type { EvidenceMap, ScoreObservation, ExternalId } from "../types/apa.ts";
import { isInteger } from "../types/apa.ts";

export function matchScoreRows<T extends ScoreObservation>(
  evidence: EvidenceMap<T> | null | undefined,
  teamId: ExternalId,
  matchId: ExternalId,
) {
  const rows = Object.values(evidence || {})
    .flatMap((group) => group.scores || [])
    .filter(
      (row): row is T & { match_position: number } =>
        row.match_external_id === matchId &&
        row.team_external_id === teamId &&
        isInteger(row.match_position) &&
        row.match_position >= 1 &&
        row.match_position <= 5,
    );
  return [...new Map(rows.map((row) => [row.match_position, row])).values()].sort(
    (a, b) => a.match_position - b.match_position,
  );
}
