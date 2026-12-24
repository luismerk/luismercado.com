import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

function summary(rows) {
  const wins = rows.filter(row => row.won === true).length;
  return { played: rows.length, wins, losses: rows.length - wins, rate: rows.length ? Math.round(1000 * wins / rows.length) / 10 + "%" : "—" };
}

function Breakdown({ title, groups, rows, field }) {
  return <section className="apa-card"><h2>{title}</h2><div style={{overflowX: "auto"}}><table className="apa-scout-table"><thead><tr>{["Group", "Played", "Won", "Lost", "Win %"].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead><tbody>{groups.map(group => {
    const stats = summary(rows.filter(row => row[field] === group));
    return <tr key={group}><th scope="row">{group}</th><td>{stats.played}</td><td>{stats.wins}</td><td>{stats.losses}</td><td>{stats.rate}</td></tr>;
  })}</tbody></table></div></section>;
}

export default function PlayerProfileScreen() {
  const { aliasId } = useParams();
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState("");
  const [session, setSession] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    setProfile(null); setError(""); setSession("");
    fetch("/api/players/" + encodeURIComponent(aliasId), { signal: controller.signal, headers: { Accept: "application/json" } })
      .then(async response => { const data = await response.json(); if (!response.ok) throw new Error(data.error || "Unable to load player."); return data; })
      .then(data => { if (!controller.signal.aborted) setProfile(data); })
      .catch(err => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [aliasId]);
  if (error) return <><Link to="/team">Back to teams</Link><h1>Player profile</h1><p role="alert">{error}</p></>;
  if (!profile) return <p role="status">Loading player profile…</p>;
  const sessions = [...new Set([...profile.memberships.map(row => row.session_name), ...profile.scores.map(row => row.session_name)])];
  const rows = profile.scores.filter(row => !session || row.session_name === session);
  const stats = summary(rows);
  return <><Link to="/team">Back to teams</Link><h1>{profile.name}</h1><p className="apa-muted">APA alias {profile.alias_external_id} · Imported results only. Missing history is not a loss.</p>
    <section className="apa-card"><h2>Performance</h2><div className="apa-evidence-filters"><label>Session<select value={session} onChange={event => setSession(event.target.value)}><option value="">All imported sessions</option>{sessions.map(name => <option key={name}>{name}</option>)}</select></label></div>
      <div className="apa-evidence-metrics">{[[stats.played,"Played"],[stats.wins,"Wins"],[stats.losses,"Losses"],[stats.rate,"Win rate"]].map(([value,label]) => <div key={label}><strong>{value}</strong><span>{label}</span></div>)}</div></section>
    <Breakdown title="Session performance" groups={sessions} rows={profile.scores} field="session_name" />
    <section className="apa-card"><h2>Team memberships</h2>{profile.memberships.map(row => <p key={row.team_external_id}>{row.session_name} · {row.team_name}</p>)}</section>
    <Breakdown title="Own skill level" groups={[2,3,4,5,6,7]} rows={rows} field="skill_level" />
    <Breakdown title="Opponent skill level" groups={[2,3,4,5,6,7]} rows={rows} field="opponent_skill_level" />
    <section className="apa-card"><h2>Individual match history</h2>{!rows.length && <p>No imported results for this selection.</p>}<div style={{overflowX:"auto"}}><table className="apa-scout-table"><thead><tr>{["Date / session","Team / opponent team","Opponent","SL","Racks","Points","Result","Source"].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead><tbody>{rows.map(row => <tr key={row.external_id}><td>{row.starts_at ? new Date(row.starts_at).toLocaleDateString() : "Unknown"}<br/>{row.session_name}</td><td>{row.team_name}<br/>vs {row.opponent_team_name}</td><td>{row.opponent_name}</td><td>{row.skill_level} / {row.opponent_skill_level}</td><td>{row.racks_won} / {row.opponent_racks_won}</td><td>{row.points} / {row.opponent_points}</td><td>{row.won ? "Win" : "Loss"}</td><td><a href={"https://league.poolplayers.com/Philadelphia/match/" + encodeURIComponent(row.match_external_id)} target="_blank" rel="noreferrer">APA #{row.match_external_id}</a></td></tr>)}</tbody></table></div></section>
  </>;
}
