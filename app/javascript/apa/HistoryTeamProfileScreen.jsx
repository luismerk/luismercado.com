import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

const teamLink = id => "/history/teams/" + encodeURIComponent(id);
const scored = row => Number.isInteger(row.points) && Number.isInteger(row.opponent_points);
function summary(rows) {
  const known = rows.filter(scored);
  return { played:known.length, wins:known.filter(row => row.points > row.opponent_points).length,
    losses:known.filter(row => row.points < row.opponent_points).length, ties:known.filter(row => row.points === row.opponent_points).length,
    points:known.reduce((sum,row) => sum+row.points,0) };
}
export default function HistoryTeamProfileScreen() {
  const {teamId} = useParams();
  const [profile,setProfile] = useState(null);
  const [error,setError] = useState("");
  useEffect(() => {
    const abort = new AbortController();
    setProfile(null); setError("");
    fetch("/api/history-teams/"+encodeURIComponent(teamId),{signal:abort.signal,headers:{Accept:"application/json"}})
      .then(async response => { const data = await response.json(); if (!response.ok) throw new Error(data.error || "Unable to load team."); return data; })
      .then(data => { if (!abort.signal.aborted) setProfile(data); })
      .catch(err => { if (!abort.signal.aborted) setError(err.message); });
    return () => abort.abort();
  },[teamId]);
  if (error) return <><Link to="/history">Back to history</Link><p role="alert">{error}</p></>;
  if (!profile) return <p role="status">Loading team profile…</p>;
  const stats = summary(profile.matches);
  const opponents = new Map();
  profile.matches.filter(scored).forEach(row => {
    if (!opponents.has(row.opponent_external_id)) opponents.set(row.opponent_external_id,[]);
    opponents.get(row.opponent_external_id).push(row);
  });
  return <><Link to="/history">Back to history</Link><h1>{profile.name}</h1><p className="apa-muted">{profile.session_name} · APA team {profile.external_id}</p>
    <section className="apa-card"><h2>Recorded team results</h2><p className="apa-muted">Known team score totals, including any official bonus points. Unscored matches are excluded; results may be partial.</p><div className="apa-evidence-metrics">{[[stats.played,"Scored matches"],[stats.wins,"Wins"],[stats.losses,"Losses"],[stats.ties,"Ties"],[stats.points,"Recorded points"],[profile.matches.filter(row => row.individual_scores_imported).length,"Imported scoresheets"]].map(([value,label]) => <div key={label}><strong>{value}</strong><span>{label}</span></div>)}</div><p>{profile.matches.length} known fixtures · {profile.schedule_imported ? "Schedule imported" : "Partial schedule"}</p></section>
    <section className="apa-card"><h2>Historical roster and contributions</h2><p className="apa-muted">Imported individual results for this team only, including former members. Individual points exclude team bonuses.</p><div className="apa-stat-table-wrap" tabIndex={0} role="region" aria-label="Historical results table"><table className="apa-scout-table"><thead><tr>{["Player","Played","Won","Win %","Points","PPM"].map(label => <th key={label}>{label}</th>)}</tr></thead><tbody>{[...profile.players].sort((a,b) => b.points-a.points || a.name.localeCompare(b.name)).map(player => <tr key={player.alias_external_id}><th scope="row"><Link to={"/players/"+encodeURIComponent(player.alias_external_id)}>{player.name}</Link></th><td>{player.played}</td><td>{player.played ? player.wins : "—"}</td><td>{player.played ? Math.round(100*player.wins/player.played)+"%" : "—"}</td><td>{player.played ? player.points : "—"}</td><td>{player.played ? (player.points/player.played).toFixed(2) : "—"}</td></tr>)}</tbody></table></div>{!profile.players.length && <p>No imported roster.</p>}</section>
    <section className="apa-card"><h2>Head-to-head team records</h2><div className="apa-stat-table-wrap" tabIndex={0} role="region" aria-label="Historical results table"><table className="apa-scout-table"><thead><tr>{["Opponent","Played","W","L","T","Points"].map(label => <th key={label}>{label}</th>)}</tr></thead><tbody>{[...opponents.entries()].map(([id,rows]) => {const record=summary(rows);return <tr key={id}><th scope="row"><Link to={teamLink(id)}>{rows[0].opponent_name}</Link></th><td>{record.played}</td><td>{record.wins}</td><td>{record.losses}</td><td>{record.ties}</td><td>{record.points}</td></tr>;})}</tbody></table></div>{!opponents.size && <p>No recorded team scores.</p>}</section>
    <section className="apa-card"><h2>Match history</h2><div className="apa-stat-table-wrap" tabIndex={0} role="region" aria-label="Historical results table"><table className="apa-scout-table"><thead><tr>{["Week","Date","Opponent","Score","Result","Scoresheet"].map(label => <th key={label}>{label}</th>)}</tr></thead><tbody>{profile.matches.map(row => <tr key={row.external_id}><td>{row.week ?? "—"}</td><td>{row.starts_at ? new Date(row.starts_at).toLocaleDateString() : "—"}</td><td><Link to={teamLink(row.opponent_external_id)}>{row.opponent_name}</Link></td><td><Link to={"/matches/"+encodeURIComponent(teamId)+"/"+encodeURIComponent(row.external_id)}>{scored(row) ? row.points+"–"+row.opponent_points : "View match"}</Link></td><td><span className="apa-history-result" data-result={scored(row) ? row.points>row.opponent_points?"win":row.points<row.opponent_points?"loss":"tie" : "unknown"}>{scored(row) ? row.points>row.opponent_points?"Win":row.points<row.opponent_points?"Loss":"Tie" : "Unknown"}</span></td><td><a href={"https://league.poolplayers.com/Philadelphia/match/"+encodeURIComponent(row.external_id)} target="_blank" rel="noreferrer">{row.individual_scores_imported?"Imported":"APA source"}</a></td></tr>)}</tbody></table></div></section>
  </>;
}
