import type { LegacyHistoryTeam } from "../types/apaAnalytics.ts";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import HistoryTeamDirectory from "./HistoryTeamDirectory";

const seasonName = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);
async function request({ signal }: { signal?: AbortSignal } = {}) {
  const response = await fetch("/api/team-history", {
    credentials: "same-origin",
    cache: "no-store",
    signal,
    headers: { Accept: "application/json" },
  });
  const body: { teams: LegacyHistoryTeam[]; error?: string } = await response.json();
  if (!response.ok) {
    throw new Error(body.error || "Unable to load team history.");
  }
  return body;
}
function SessionTable({ team }: { team: LegacyHistoryTeam }) {
  return (
    <section className="apa-card apa-history-team">
      <div className="apa-history-heading">
        <h2>{team.name}</h2>
        <span className="apa-muted">
          {team.sessions.length} {team.sessions.length === 1 ? "session" : "sessions"}
        </span>
      </div>
      {team.sessions.length === 0 ? (
        <p className="apa-muted">No team session results recorded yet.</p>
      ) : (
        <>
          <div className="apa-stat-table-wrap" tabIndex={0} aria-label={team.name + " session results"}>
            <table className="apa-stat-table">
              <thead>
                <tr>
                  {["Session", "Pts", "Played", "W", "L", "T", "Win %", "Rank"].map((label) => (
                    <th key={label} scope="col">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {team.sessions.map((result) => (
                  <tr key={result.id}>
                    <th scope="row">
                      {seasonName(result.season)} {result.year}
                    </th>
                    {(["session_points", "matches_played", "matches_won", "matches_lost", "matches_tied"] as const).map(
                      (key) => (
                        <td key={key}>{result[key] ?? "—"}</td>
                      ),
                    )}
                    <td>
                      {result.win_rate == null ? (
                        "—"
                      ) : (
                        <div className="apa-stat-rate">
                          <strong>{result.win_rate}%</strong>
                          <span className="apa-stat-track" aria-hidden="true">
                            <span style={{ width: `${Math.max(0, Math.min(100, Number(result.win_rate)))}%` }} />
                          </span>
                        </div>
                      )}
                    </td>
                    <td>
                      {result.division_rank == null ? (
                        "—"
                      ) : (
                        <span className="apa-history-rank" data-first={Number(result.division_rank) === 1}>
                          {result.division_rank}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="apa-muted">
            Legacy manually recorded · — means unknown. Team matches, not individual player matches.
          </p>
        </>
      )}
    </section>
  );
}
export default function TeamHistoryScreen() {
  const [teams, setTeams] = useState<LegacyHistoryTeam[] | null>(null);
  const [filter, setFilter] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    const abort = new AbortController();
    request({ signal: abort.signal })
      .then((result) => {
        setTeams(result.teams);
      })
      .catch((err) => {
        if (!abort.signal.aborted) {
          setError(err.message);
        }
      });
    return () => abort.abort();
  }, []);
  const visible = teams?.filter((team) => !filter || String(team.id) === filter) || [];
  return (
    <>
      <h1>History</h1>
      <p>Explore imported teams and results from past sessions.</p>
      <HistoryTeamDirectory />
      <details className="apa-card apa-history-archive">
        <summary>Archived manual session summaries</summary>
        <p className="apa-muted">Previously recorded results, separate from imported APA history.</p>
        {teams === null && !error && <p>Loading history…</p>}
        {(teams?.length ?? 0) > 0 && (
          <section className="apa-card apa-roster-form apa-history-filter">
            <label htmlFor="history-filter">Show team</label>
            <select id="history-filter" value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="">All teams</option>
              {teams?.map((team) => (
                <option key={team.id} value={team.id}>
                  {team.name}
                </option>
              ))}
            </select>
            <span className="apa-muted">
              {visible.length} teams · {visible.reduce((total, team) => total + team.sessions.length, 0)} sessions
            </span>
          </section>
        )}
        {visible.map((team) => (
          <SessionTable key={team.id} team={team} />
        ))}
        {teams?.length === 0 && (
          <section className="apa-card">
            <p>No team history available yet.</p>
          </section>
        )}
        {error && (
          <p role="alert" className="apa-error">
            {error}
          </p>
        )}
      </details>
      <Link className="apa-link" to="/stats">
        View team statistics
      </Link>
    </>
  );
}
