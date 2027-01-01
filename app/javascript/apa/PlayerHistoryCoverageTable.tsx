import { useState } from "react";
import { Link } from "react-router-dom";
import type { PlayerHistoryCoverage } from "../types/apaSync.ts";

const hasGap = (p: PlayerHistoryCoverage) =>
  !p.discovery_checked || p.pending_sessions !== 0 || p.missing_schedules > 0 || p.pending_team_matches > 0;

function CoverageSummary({ players }: { players: PlayerHistoryCoverage[] }) {
  const metrics = [
    ["Players", players.length],
    ["Imported appearances", players.reduce((sum, p) => sum + p.imported_matches, 0)],
    ["Discovery gaps", players.filter((p) => !p.discovery_checked || p.pending_sessions !== 0).length],
    ["Schedule gaps", players.filter((p) => p.missing_schedules > 0).length],
    ["Score gaps", players.filter((p) => p.pending_team_matches > 0).length],
    ["Excluded appearances", players.reduce((sum, p) => sum + p.imported_matches - p.eligible_matches, 0)],
  ];
  return (
    <div className="apa-team-summary">
      {metrics.map(([label, value]) => (
        <div key={label}>
          <small>{label}</small>
          <strong>{value}</strong>
        </div>
      ))}
    </div>
  );
}

export default function PlayerHistoryCoverageTable({ players }: { players: PlayerHistoryCoverage[] }) {
  const [search, setSearch] = useState("");
  const [onlyGaps, setOnlyGaps] = useState(false);
  const [sort, setSort] = useState("name");
  const query = search.trim().toLowerCase();
  const visible = players.filter((p) => (!onlyGaps || hasGap(p)) && p.name.toLowerCase().includes(query));
  visible.sort((a, b) => {
    if (sort === "scores") {
      return b.pending_team_matches - a.pending_team_matches;
    }
    if (sort === "schedules") {
      return b.missing_schedules - a.missing_schedules;
    }
    if (sort === "evidence") {
      return a.eligible_matches - b.eligible_matches;
    }
    return a.name.localeCompare(b.name);
  });
  return (
    <details>
      <summary>Per-player historical coverage ({players.length})</summary>
      <p className="apa-muted">
        Imported appearances and prediction-eligible records are counted separately. Official historical totals are
        unavailable; completed discovery and zero known gaps do not establish complete APA history.
      </p>
      <CoverageSummary players={players} />
      <p className="apa-muted">
        Schedule gaps indicate missing import confirmations, not necessarily missing matches. Shared team gaps can affect
        multiple players. Use Fill history gaps or Retry unresolved scores above to recover known gaps.
      </p>
      <div className="apa-roster-actions">
        <label>
          Search players <input value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <label>
          <input type="checkbox" checked={onlyGaps} onChange={(e) => setOnlyGaps(e.target.checked)} /> Only players with gaps
        </label>
        <label>
          Sort by{" "}
          <select value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="name">Name</option>
            <option value="scores">Most pending scores</option>
            <option value="schedules">Most missing schedules</option>
            <option value="evidence">Least eligible evidence</option>
          </select>
        </label>
      </div>
      <p>
        Showing {visible.length} of {players.length} players
      </p>
      <div className="apa-coverage-table-wrap">
        <table className="apa-scout-table">
          <thead>
            <tr>
              {[
                "Player",
                "SL",
                "Imported",
                "Current SL",
                "Eligible",
                "Eligible current SL",
                "First match",
                "Last match",
                "Pending sessions (5 years)",
                "Missing schedules",
                "Pending non-bye scores",
                "Official total",
              ].map((label) => (
                <th key={label}>{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map((p) => (
              <tr key={p.alias_external_id}>
                <td>
                  <Link to={"/players/" + encodeURIComponent(p.alias_external_id)}>{p.name}</Link>
                </td>
                <td>{p.skill_level ?? "—"}</td>
                <td>{p.imported_matches}</td>
                <td>{p.current_skill_matches ?? "—"}</td>
                <td>{p.eligible_matches}</td>
                <td>{p.eligible_current_skill_matches ?? "—"}</td>
                <td>{p.earliest?.slice(0, 10) ?? "—"}</td>
                <td>{p.latest?.slice(0, 10) ?? "—"}</td>
                <td>{p.discovery_checked ? (p.pending_sessions ?? "Unknown") : "Not checked"}</td>
                <td>{p.missing_schedules}</td>
                <td>{p.pending_team_matches}</td>
                <td>{p.official_matches ?? "Unavailable"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
