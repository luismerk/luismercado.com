import { Link } from "react-router-dom";
import type { PlayerHistoryCoverage } from "../types/apaSync.ts";

export default function PlayerHistoryCoverageTable({ players }: { players: PlayerHistoryCoverage[] }) {
  return (
    <details>
      <summary>Per-player historical coverage ({players.length})</summary>
      <p className="apa-muted">
        Imported appearances and prediction-eligible records are counted separately. Official historical totals are
        unavailable; completed discovery and zero known gaps do not establish complete APA history.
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
            {players.map((p) => (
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
