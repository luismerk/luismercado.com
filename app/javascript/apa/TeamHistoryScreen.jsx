import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

const seasons = ["spring", "summer", "fall"];
const metrics = [
  ["session_points", "Session points", 0, 100000],
  ["matches_played", "Team matches played", 0, 10000],
  ["matches_won", "Team matches won", 0, 10000],
  ["matches_tied", "Team matches tied", 0, 10000],
  ["division_rank", "Division finish", 1, 1000]
];
const empty = () => ({ year: String(new Date().getFullYear()), season: "fall", ...Object.fromEntries(metrics.map(([key]) => [key, ""])) });
const seasonName = (value) => value.charAt(0).toUpperCase() + value.slice(1);
async function request(options = {}) {
  const response = await fetch("/api/team-history", { credentials: "same-origin", cache: "no-store", ...options, headers: { Accept: "application/json", ...options.headers } });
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
      <p className="apa-muted">Manually recorded · — means unknown. Team matches, not individual player matches.</p>
    </>}
  </section>;
}
export default function TeamHistoryScreen() {
  const [teams, setTeams] = useState(null);
  const [teamId, setTeamId] = useState("");
  const [filter, setFilter] = useState("");
  const [name, setName] = useState("");
  const [fields, setFields] = useState(empty);
  const [confirmed, setConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  useEffect(() => {
    const abort = new AbortController();
    request({ signal: abort.signal }).then((result) => {
      setTeams(result.teams);
      setTeamId(String(result.teams[0]?.id || ""));
    }).catch((err) => { if (!abort.signal.aborted) setError(err.message); });
    return () => abort.abort();
  }, []);
  const update = (key, value) => setFields((current) => ({ ...current, [key]: value }));
  async function save(event) {
    event.preventDefault();
    if (!confirmed || saving || !teams) return;
    setSaving(true); setError(""); setMessage("");
    try {
      const history = { team_id: teamId ? Number(teamId) : null, team_name: teamId ? null : name, year: Number(fields.year), season: fields.season };
      for (const [key] of metrics) history[key] = fields[key] === "" ? null : Number(fields[key]);
      const csrf = document.querySelector('meta[name="csrf-token"]')?.content;
      const result = await request({ method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf || "" }, body: JSON.stringify({ confirmed: true, history }) });
      setTeams((current) => [...current.filter((team) => team.id !== result.team.id), result.team].sort((a, b) => a.name.localeCompare(b.name)));
      setTeamId(String(result.team.id)); setFilter(String(result.team.id)); setName(""); setConfirmed(false);
      setFields((current) => ({ ...empty(), year: current.year, season: current.season }));
      setMessage("Session result saved.");
    } catch (err) { setError(err.message); } finally { setSaving(false); }
  }
  return <>
    <h1>Team history</h1>
    <p>Compare results across past sessions for any team you belonged to.</p>
    <p className="apa-muted">No automatic APA import yet. Record results from your authorized Member Services history; leave unavailable numbers blank.</p>
    {teams === null && !error && <p>Loading history…</p>}
    {teams?.length > 0 && <section className="apa-card apa-roster-form">
      <label htmlFor="history-filter">Show team</label>
      <select id="history-filter" value={filter} onChange={(e) => setFilter(e.target.value)}><option value="">All teams</option>{teams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}</select>
    </section>}
    {teams?.filter((team) => !filter || String(team.id) === filter).map((team) => <SessionTable key={team.id} team={team} />)}
    {teams?.length === 0 && <section className="apa-card"><p>No history yet. Add a past team and session even if you no longer have its roster.</p></section>}
    <section className="apa-card">
      <h2>Record past session</h2>
      <form className="apa-roster-form" onSubmit={save}>
        <fieldset disabled={!teams || saving}>
          <label htmlFor="history-team">Team</label>
          <select id="history-team" value={teamId} onChange={(e) => setTeamId(e.target.value)}><option value="">Add a past team</option>{teams?.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}</select>
          {!teamId && <><label htmlFor="history-name">Team name</label><input id="history-name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={80}/><p className="apa-muted">For active teams, save the roster on Team first. History-only teams do not have a roster.</p></>}
          <div className="apa-history-fields">
            <div><label htmlFor="history-year">Year</label><input id="history-year" required type="number" min="1979" max="2100" value={fields.year} onChange={(e) => update("year", e.target.value)}/></div>
            <div><label htmlFor="history-season">Session</label><select id="history-season" value={fields.season} onChange={(e) => update("season", e.target.value)}>{seasons.map((season) => <option key={season} value={season}>{seasonName(season)}</option>)}</select></div>
            {metrics.map(([key, label, min, max]) => <div key={key}><label htmlFor={"history-" + key}>{label}</label><input id={"history-" + key} type="number" min={min} max={max} step="1" value={fields[key]} onChange={(e) => update(key, e.target.value)}/></div>)}
          </div>
          <p className="apa-muted">Enter at least one result. Use team-level totals; losses stay unknown if ties are unknown.</p>
          <label className="apa-confirm"><input type="checkbox" required checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)}/> I belonged to this team and am authorized to retain these results.</label>
          <div className="apa-roster-actions"><button type="submit" disabled={!confirmed || saving || !teams}>{saving ? "Saving…" : "Save session"}</button></div>
        </fieldset>
      </form>
      {message && <p role="status">{message}</p>}
      {error && <p role="alert" className="apa-error">{error}</p>}
    </section>
    <Link className="apa-link" to="/stats">View individual player statistics</Link>
  </>;
}
