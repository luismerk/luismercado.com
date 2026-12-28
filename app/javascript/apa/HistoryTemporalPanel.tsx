import type { TemporalAudit, TemporalRow } from "../types/apaAnalytics.ts";
export default function HistoryTemporalPanel({ data }: { data?: TemporalAudit }) {
  if (!data) {
    return null;
  }
  const table = (rows: TemporalRow[]) => (
    <table>
      <thead>
        <tr>
          <th>Match / ID</th>
          <th>Session</th>
          <th>Scheduled</th>
          <th>Imported</th>
          <th>Positions</th>
          <th>Failure</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={i}>
            <td>
              {row.home} vs {row.away} ({row.id})
            </td>
            <td>
              {row.session} ({row.session_id})
            </td>
            <td>{row.starts_at ? new Date(row.starts_at).toLocaleString() : "Unknown"}</td>
            <td>{row.imported_at ? new Date(row.imported_at).toLocaleString() : "—"}</td>
            <td>{row.positions}</td>
            <td>{row.failure || "—"}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
  return (
    <>
      <h3>Duplicate and temporal consistency</h3>
      <p className="apa-muted">
        Identical score groups compare player aliases, positions, skill levels, points and racks regardless of home/away
        order. These are candidates, not confirmed duplicates. Future session labels alone do not establish incorrect
        dates.
      </p>
      {(
        [
          ["repeated_match_ids", "Repeated official match IDs"],
          ["identical_score_groups", "Identical individual score groups"],
          ["future_scored", "Future-dated matches with results"],
          ["future_session_scored", "Future-year sessions with results"],
          ["imported_before_start", "Results imported before scheduled start"],
          ["failed_matches", "Import failure details"],
        ] as const
      ).map(([key, label]) => (
        <details key={key}>
          <summary>
            {label} ({data.counts[key] ?? data[key].length})
          </summary>
          <div className="apa-coverage-table-wrap">
            {key === "repeated_match_ids" || key === "identical_score_groups"
              ? data[key].map((group, i) => (
                  <div key={i}>
                    <h4>Candidate group {i + 1}</h4>
                    {table(group)}
                  </div>
                ))
              : table(data[key])}
          </div>
        </details>
      ))}
    </>
  );
}
