import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

export default function HistoryTeamDirectory() {
  const [teams,setTeams] = useState(null);
  const [error,setError] = useState("");
  const [query,setQuery] = useState("");
  const [session,setSession] = useState("");
  useEffect(() => {
    const abort = new AbortController();
    fetch("/api/history-teams", {signal:abort.signal,headers:{Accept:"application/json"}})
      .then(async response => { const data = await response.json(); if (!response.ok) throw new Error(data.error || "Unable to load teams."); return data.teams; })
      .then(data => { if (!abort.signal.aborted) setTeams(data); })
      .catch(err => { if (!abort.signal.aborted) setError(err.message); });
    return () => abort.abort();
  },[]);
  if (error) return <p role="alert">{error}</p>;
  if (!teams) return <p role="status">Loading imported teams…</p>;
  const sessions = [...new Map(teams.map(team => [team.session_external_id,team.session_name])).entries()].sort((a,b) => Number(b[0])-Number(a[0]));
  const rows = teams.filter(team => team.name.toLowerCase().includes(query.trim().toLowerCase()) && (!session || team.session_external_id === session));
  return <section className="apa-card apa-player-directory"><h2>Imported team profiles</h2><p className="apa-muted">Each team is identified by its official session-specific ID. Teams with identical names remain separate.</p><div className="apa-evidence-filters"><label>Team name<input type="search" value={query} onChange={event => setQuery(event.target.value)} /></label><label>Session<select value={session} onChange={event => setSession(event.target.value)}><option value="">All sessions</option>{sessions.map(([id,name]) => <option key={id} value={id}>{name}</option>)}</select></label></div><p className="apa-muted">{rows.length} of {teams.length} teams</p><div className="apa-stat-table-wrap" tabIndex={0} aria-label="Imported teams"><table className="apa-scout-table"><thead><tr><th>Team</th><th>Session</th><th>Schedule</th></tr></thead><tbody>{rows.map(team => <tr key={team.external_id}><th scope="row"><Link to={"/history/teams/"+encodeURIComponent(team.external_id)}>{team.name}</Link></th><td>{team.session_name}</td><td>{team.schedule_imported ? "Imported" : "Partial / not imported"}</td></tr>)}</tbody></table></div></section>;
}
