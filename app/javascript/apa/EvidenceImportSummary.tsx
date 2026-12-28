import type { SnapshotTeam, RosterPlayer, ScoreObservation } from "../types/apa.ts";

export const historyStatus: Record<string, string> = {
  access_rejected: "History access rejected",
  legacy_history: "Legacy history unavailable",
  rate_limited: "Rate limited",
  unsupported_response: "Unsupported history response",
  unavailable: "History unavailable",
  complete: "Synced",
  token_expired: "Token expired",
};

export function EvidenceImportSummary({
  imported,
  individualCount,
  failures,
  matchEntries,
  team,
  rejected,
  entries,
  expired,
}: {
  imported: import("../types/apa.ts").MatchEvidence<ScoreObservation>[];
  individualCount: number;
  failures: import("../types/apa.ts").MatchEvidence<ScoreObservation>[];
  matchEntries: import("../types/apa.ts").MatchEvidence<ScoreObservation>[];
  team: SnapshotTeam;
  rejected: number;
  entries: {
    player: RosterPlayer & { external_id: import("../types/apa.ts").ExternalId };
    history: { scores: ScoreObservation[]; status: string } | undefined;
  }[];
  expired: boolean;
}) {
  return (
    <>
      <div className="apa-evidence-metrics" role="status">
        <div>
          <strong>{imported.length}</strong>
          <span>Loaded team matches</span>
        </div>
        <div>
          <strong>{individualCount}</strong>
          <span>Loaded individual matchups</span>
        </div>
        <div>
          <strong>{failures.length}</strong>
          <span>Failed attempts</span>
        </div>
      </div>
      {failures.length > 0 && (
        <p className="apa-muted">
          {Object.entries(
            failures.reduce<Record<string, number>>(
              (counts, entry) => ({
                ...counts,
                [entry.status ?? "undefined"]: (counts[entry.status ?? "undefined"] || 0) + 1,
              }),
              {},
            ),
          )
            .map(([status, count]) => `${historyStatus[status] || "Unknown status"}: ${count}`)
            .join(" · ")}
          . Previously imported results are retained.
        </p>
      )}
      {matchEntries.length === 0 && (
        <p className="apa-muted">
          No finalized team match retrieval recorded yet. Synchronize with player statistics enabled.
        </p>
      )}
      {team.match_history_diagnostics && (
        <details className="apa-evidence-diagnostics">
          <summary>Synchronization details</summary>
          <p role="status">
            Selected team schedule sync: {new Date(team.match_history_diagnostics.attempted_at).toLocaleString()} ·{" "}
            {team.match_history_diagnostics.enabled ? "Enabled" : "Disabled"} ·{" "}
            {team.match_history_diagnostics.schedule_available ? "Schedule available" : "Schedule unavailable"} ·{" "}
            {team.match_history_diagnostics.scored_matches} match candidates eligible ·{" "}
            {team.match_history_diagnostics.attempted_matches} attempted.
          </p>
        </details>
      )}
      {matchEntries.length === 0 && rejected > 0 && (
        <p role="status">
          The previous player-history query was rejected for {rejected} of {entries.length} players. This does not
          invalidate synchronized rosters or schedules. The response does not establish whether the credential or
          history access is restricted.
        </p>
      )}
      {matchEntries.length === 0 && expired && (
        <p role="status">
          APA explicitly reported an expired token during history sync. Previously retrieved scores remain available.
        </p>
      )}
    </>
  );
}
