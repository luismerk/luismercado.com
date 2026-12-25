import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import TeamSelect from "./TeamSelect";
import { useSnapshotTeam } from "./useSnapshotTeam";

async function snapshotRequest(options = {}) {
  const response = await fetch("/api/league-snapshot", {
    credentials: "same-origin", cache: "no-store", ...options,
    headers: { Accept: "application/json", ...options.headers }
  });
  if (response.status === 401) throw new Error("Your dashboard session expired. Sign in again.");
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || "Unable to load APA data. Try again.");
  return result;
}

export default function TeamScreen() {
  const [snapshot,setSnapshot]=useState(null);
  const [error,setError]=useState("");
  useEffect(()=>{const abort=new AbortController();snapshotRequest({signal:abort.signal}).then(result=>{if(!abort.signal.aborted)setSnapshot(result);}).catch(failure=>{if(!abort.signal.aborted)setError(failure.message);});return ()=>abort.abort();},[]);
  const teams=snapshot?.teams||[];
  const [selected,setSelectedId]=useSnapshotTeam(teams);
  const roster = selected?.players || [];
  const levels = roster.map(player => player.skill_level).filter(level => Number.isInteger(level) && level >= 2 && level <= 7);
  const counts = new Map((selected?.player_statistics?.players || []).filter(player => player.external_id).map(player => [player.external_id, player]));

  return <>
    <header className="apa-team-title"><h1>Teams</h1><p className="apa-muted">Explore your team rosters and player performance.</p></header>
    <section className="apa-card apa-team-overview"><h2>Your APA teams</h2>
    {!snapshot&&!error&&<p role="status">Loading teams…</p>}
    {error&&<p role="alert" className="apa-error">{error}</p>}
    {snapshot&&!selected&&<p>No teams available yet.</p>}
        {selected && <>
          <TeamSelect id="synced-team" teams={teams} selectedId={selected.external_id} onChange={setSelectedId} />
          <div className="apa-team-summary">
            <div><small>Players</small><strong>{roster.length}</strong></div>
            <div><small>Average SL</small><strong>{levels.length ? (levels.reduce((a, b) => a + b, 0) / levels.length).toFixed(1) : "—"}</strong></div>
            <div><small>Skill range</small><strong>{levels.length ? Math.min(...levels) + "–" + Math.max(...levels) : "—"}</strong></div>
          </div>
          <div className="apa-team-roster">
            <h3>Roster</h3>
            <div className="apa-team-player-grid">
              {roster.map((player, index) => {
                const stats = counts.get(player.external_id);
                const played = stats?.matches_played;
                const won = stats?.matches_won;
                const known = Number.isInteger(played) && Number.isInteger(won) && played >= won && won >= 0;
                return <article className="apa-team-player-card" key={player.external_id || index}>
                  <span className="apa-team-skill" data-level={player.skill_level ?? "unknown"} aria-label={player.skill_level == null ? "Unknown skill level" : "Skill level " + player.skill_level}>{player.skill_level ?? "—"}</span>
                  <div><strong>{player.alias_external_id ? <Link to={"/players/" + encodeURIComponent(player.alias_external_id)}>{player.name}</Link> : player.name}</strong><small>{known ? won + " wins / " + played + " played" : "Statistics unavailable"}</small></div>
                  {known && played > 0 && <span className="apa-team-win-rate">{Math.round(100 * won / played)}%</span>}
                </article>;
              })}
            </div>
            {!roster.length && <p className="apa-muted">No roster players available.</p>}
          </div>
        </>}
      </section>
  </>;
}
