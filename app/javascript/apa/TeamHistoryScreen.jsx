import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

const seasonName = (value) => value.charAt(0).toUpperCase() + value.slice(1);
async function request({ signal } = {}) {
  const response = await fetch("/api/team-history", { credentials: "same-origin", cache: "no-store", signal, headers: { Accept: "application/json" } });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || "Unable to load team history.");
  return body;
}
function SessionTable({ team }) {
  return <section className="apa-card">
    <h2>{team.name}</h2>
    {team.sessions.length === 0 ? <p className="apa-muted">No team session results recorded yet.</p> : <>
      <div className="apa-stat-table-wrap" tabIndex={0} aria-label={team.name + " session results"}>
        <table className="apa-stat-table">
          <thead><tr>{["Session", "Pts", "Played", "W", "L", "T", "Win %", "Rank"].map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody>{team.sessions.map((result) => <tr key={result.id}>
            <th scope="row">{seasonName(result.season)} {result.year}</th>
            {["session_points", "matches_played", "matches_won", "matches_lost", "matches_tied"].map((key) => <td key={key}>{result[key] ?? "—"}</td>)}
            <td>{result.win_rate == null ? "—" : result.win_rate + "%"}</td><td>{result.division_rank ?? "—"}</td>
          </tr>)}</tbody>
        </table>
      </div>
      <p className="apa-muted">Legacy manually recorded · — means unknown. Team matches, not individual player matches.</p>
    </>}
  </section>;
}
export default function TeamHistoryScreen() {
  const [teams, setTeams] = useState(null);
  const [filter, setFilter] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    const abort = new AbortController();
    request({ signal: abort.signal }).then((result) => {
      setTeams(result.teams);
    }).catch((err) => { if (!abort.signal.aborted) setError(err.message); });
    return () => abort.abort();
  }, []);
  return <>
    <h1>Team history</h1>
    <p>Compare results across past sessions for any team you belonged to.</p>
    <p className="apa-muted">Automatic APA history synchronization is not connected yet. Previously saved results remain read-only.</p>
    {teams === null && !error && <p>Loading history…</p>}
    {teams?.length > 0 && <section className="apa-card apa-roster-form">
      <label htmlFor="history-filter">Show team</label>
      <select id="history-filter" value={filter} onChange={(e) => setFilter(e.target.value)}><option value="">All teams</option>{teams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}</select>
    </section>}
    {teams?.filter((team) => !filter || String(team.id) === filter).map((team) => <SessionTable key={team.id} team={team} />)}
    {teams?.length === 0 && <section className="apa-card"><p>No synchronized or previously saved history yet.</p></section>}
    {error && <p role="alert" className="apa-error">{error}</p>}
    <Link className="apa-link" to="/stats">View individual player statistics</Link>
  </>;
}
