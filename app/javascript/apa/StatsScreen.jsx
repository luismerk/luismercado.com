import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

async function jsonRequest(path, { signal } = {}) {
  const response = await fetch(path, { credentials: "same-origin", cache: "no-store", signal, headers: { Accept: "application/json" } });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Unable to complete the request.");
  return result;
}

function TeamStats({ team }) {
  const [snapshots, setSnapshots] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [selectedSnapshot, setSelectedSnapshot] = useState("");

  useEffect(() => {
    const abort = new AbortController();
    jsonRequest(`/api/teams/${team.id}/statistics`, { signal: abort.signal })
      .then((result) => setSnapshots(result.snapshots))
      .catch((error) => { if (!abort.signal.aborted) setLoadError(error.message); });
    return () => abort.abort();
  }, [team.id]);

  const observation = snapshots?.find((snapshot) => String(snapshot.id) === selectedSnapshot) || snapshots?.[0];
  const known = observation?.players.filter((player) => player.matches_played !== null) || [];
  const played = known.reduce((total, player) => total + player.matches_played, 0);
  const won = known.reduce((total, player) => total + player.matches_won, 0);

  return (
    <>
      <section className="apa-card">
        <h2>{team.name}</h2>
        {loadError && <p role="alert" className="apa-error">{loadError}</p>}
        {snapshots === null && !loadError && <p>Loading statistics…</p>}
        {snapshots?.length === 0 && <p>No saved observations. Automatic APA statistics synchronization is not connected yet.</p>}
        {observation && (
          <>
            <div className="apa-roster-form">
              <label htmlFor="stat-observation">Observation history</label>
              <select id="stat-observation" value={String(observation.id)} onChange={(event) => setSelectedSnapshot(event.target.value)}>
                {snapshots.map((item) => <option key={item.id} value={item.id}>{item.session_label} · {item.recorded_on}</option>)}
              </select>
            </div>
            <div className="apa-metrics">
              <section className="apa-card"><span className="apa-muted">Session points</span><strong>{observation.session_points ?? "—"}</strong></section>
              <section className="apa-card"><span className="apa-muted">Known player matches</span><strong>{known.length ? played : "—"}</strong></section>
              <section className="apa-card"><span className="apa-muted">Known player win rate</span><strong>{played ? `${(100 * won / played).toFixed(1)}%` : "—"}</strong></section>
            </div>
            <p className="apa-muted">Legacy manual cumulative session observation · {known.length} of {observation.players.length} players have match counts. These are player matches, not team match results.</p>
            <div className="apa-stat-table-wrap">
              <table className="apa-stat-table">
                <thead><tr><th>Player</th><th>SL</th><th>Played</th><th>Won</th><th>Win %</th></tr></thead>
                <tbody>{observation.players.map((player) => (
                  <tr key={player.player_id}><th scope="row">{player.name}</th><td>{player.skill_level ?? "—"}</td><td>{player.matches_played ?? "—"}</td><td>{player.matches_won ?? "—"}</td><td>{player.win_rate == null ? "—" : `${player.win_rate}%`}</td></tr>
                ))}</tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </>
  );
}

export default function StatsScreen() {
  const [teams, setTeams] = useState(null);
  const [selectedId, setSelectedId] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const abort = new AbortController();
    jsonRequest("/api/teams", { signal: abort.signal })
      .then((result) => { setTeams(result.teams); setSelectedId(String(result.teams[0]?.id || "")); })
      .catch((error) => { if (!abort.signal.aborted) setError(error.message); });
    return () => abort.abort();
  }, []);

  const selectedTeam = teams?.find((team) => String(team.id) === selectedId);
  return (
    <>
      <h1>Team statistics</h1>
      <p className="apa-muted">Previously saved observations are read-only until official APA synchronization is available.</p>
      <p><Link to="/history" className="apa-link">Compare team results across sessions</Link></p>
      {error && <section className="apa-card"><p className="apa-error" role="alert">{error}</p></section>}
      {teams === null && !error && <p>Loading your teams…</p>}
      {teams?.length === 0 && <section className="apa-card"><p>No synchronized or previously saved teams yet.</p><Link className="apa-link" to="/team">View teams</Link></section>}
      {selectedTeam && (
        <>
          <section className="apa-card apa-roster-form">
            <label htmlFor="stats-team">Your team</label>
            <select id="stats-team" value={selectedId} onChange={(event) => setSelectedId(event.target.value)}>
              {teams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}
            </select>
          </section>
          {selectedTeam.players.length > 0 ? <TeamStats key={selectedTeam.id} team={selectedTeam} /> : <section className="apa-card"><p>This past team has no saved player roster. <Link to="/history">View its team session results</Link>.</p></section>}
        </>
      )}
    </>
  );
}
