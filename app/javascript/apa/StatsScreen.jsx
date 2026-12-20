import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

const localDate = () => {
  const now = new Date();
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-");
};
const optionalNumber = (value) => value === "" ? null : Number(value);
const draftRows = (team) => team.players.map((player) => ({
  player_id: player.id, name: player.name, skill_level: player.skill_level == null ? "" : String(player.skill_level),
  matches_played: "", matches_won: ""
}));

async function jsonRequest(path, options = {}) {
  const response = await fetch(path, { credentials: "same-origin", cache: "no-store", ...options, headers: { Accept: "application/json", ...options.headers } });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Unable to complete the request.");
  return result;
}

function TeamStats({ team }) {
  const [snapshots, setSnapshots] = useState(null);
  const [session, setSession] = useState("");
  const [recordedOn, setRecordedOn] = useState(localDate);
  const [points, setPoints] = useState("");
  const [rows, setRows] = useState(() => draftRows(team));
  const [confirmed, setConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [selectedSnapshot, setSelectedSnapshot] = useState("");

  useEffect(() => {
    const abort = new AbortController();
    jsonRequest(`/api/teams/${team.id}/statistics`, { signal: abort.signal })
      .then((result) => setSnapshots(result.snapshots))
      .catch((error) => { if (!abort.signal.aborted) setLoadError(error.message); });
    return () => abort.abort();
  }, [team.id]);

  function updatePlayer(id, field, value) {
    setRows((current) => current.map((row) => row.player_id === id ? { ...row, [field]: value } : row));
  }

  async function save(event) {
    event.preventDefault();
    if (!confirmed || saving || snapshots === null) return;
    setSaving(true);
    setError("");
    try {
      const csrf = document.querySelector('meta[name="csrf-token"]')?.content;
      const result = await jsonRequest(`/api/teams/${team.id}/statistics`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf || "" },
        body: JSON.stringify({ confirmed: true, statistics: {
          session_label: session, recorded_on: recordedOn, session_points: optionalNumber(points),
          players: rows.map(({ player_id, skill_level, matches_played, matches_won }) => ({
            player_id, skill_level: optionalNumber(skill_level), matches_played: optionalNumber(matches_played), matches_won: optionalNumber(matches_won)
          }))
        } })
      });
      setSnapshots((current) => [result.snapshot, ...current].sort((a, b) => b.recorded_on.localeCompare(a.recorded_on) || b.id - a.id).slice(0, 100));
      setSelectedSnapshot(String(result.snapshot.id));
      setConfirmed(false);
    } catch (error) {
      setError(error.message);
    } finally {
      setSaving(false);
    }
  }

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
        {snapshots?.length === 0 && <p>No observations recorded yet.</p>}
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
            <p className="apa-muted">Manual cumulative session observation · {known.length} of {observation.players.length} players have match counts. These are player matches, not team match results.</p>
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
      <section className="apa-card">
        <h2>Record session statistics</h2>
        <p>Enter cumulative session totals for this date. Leave unknown values blank. Existing observations are kept for history.</p>
        <form className="apa-roster-form" onSubmit={save}>
          <fieldset disabled={saving || snapshots === null}>
            <label htmlFor="stats-session">Session name</label>
            <input id="stats-session" required maxLength={80} value={session} onChange={(event) => setSession(event.target.value)} placeholder="Spring session" />
            <label htmlFor="stats-date">Observation date</label>
            <input id="stats-date" required type="date" value={recordedOn} onChange={(event) => setRecordedOn(event.target.value)} />
            <label htmlFor="stats-points">Team session points</label>
            <input id="stats-points" type="number" min="0" max="100000" step="1" value={points} onChange={(event) => setPoints(event.target.value)} />
            {rows.map((row) => (
              <fieldset className="apa-stat-player" key={row.player_id}>
                <legend>{row.name}</legend>
                <div><label htmlFor={`sl-${row.player_id}`}>Skill level</label><select id={`sl-${row.player_id}`} value={row.skill_level} onChange={(event) => updatePlayer(row.player_id, "skill_level", event.target.value)}><option value="">Unknown</option>{[2, 3, 4, 5, 6, 7].map((level) => <option key={level} value={level}>{level}</option>)}</select></div>
                <div><label htmlFor={`played-${row.player_id}`}>Played</label><input id={`played-${row.player_id}`} type="number" min="0" max="10000" step="1" value={row.matches_played} onChange={(event) => updatePlayer(row.player_id, "matches_played", event.target.value)} /></div>
                <div><label htmlFor={`won-${row.player_id}`}>Won</label><input id={`won-${row.player_id}`} type="number" min="0" max={row.matches_played || "10000"} step="1" value={row.matches_won} onChange={(event) => updatePlayer(row.player_id, "matches_won", event.target.value)} /></div>
              </fieldset>
            ))}
            <label className="apa-confirm"><input type="checkbox" required checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} /> I have permission to retain these own-team statistics.</label>
            <div className="apa-roster-actions"><button type="submit" disabled={!confirmed || saving}>{saving ? "Saving…" : "Save observation"}</button></div>
          </fieldset>
        </form>
        {error && <p className="apa-error" role="alert">{error}</p>}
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
      <p><Link to="/history" className="apa-link">Compare team results across sessions</Link></p>
      {error && <section className="apa-card"><p className="apa-error" role="alert">{error}</p></section>}
      {teams === null && !error && <p>Loading your teams…</p>}
      {teams?.length === 0 && <section className="apa-card"><p>Save an authorized own-team roster to begin tracking statistics.</p><Link className="apa-link" to="/team">Set up team</Link></section>}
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
