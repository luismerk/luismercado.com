import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import TeamSelect from "./TeamSelect";
import { playerMatchMetrics, sortPlayers } from "./playerStatistics";

import { useSnapshotTeam } from "./useSnapshotTeam";

const display = value => value ?? "—";

export default function StatsScreen() {
  const [snapshot, setSnapshot] = useState(null);
  const [sort, setSort] = useState("name");
  const [error, setError] = useState("");

  useEffect(() => {
    const abort = new AbortController();
    fetch("/api/league-snapshot", {
      credentials: "same-origin", cache: "no-store", signal: abort.signal, headers: { Accept: "application/json" }
    }).then(async response => {
      if (response.status === 401) throw new Error("Your dashboard session expired. Sign in again.");
      if (!response.ok) throw new Error("Unable to load player statistics.");
      const result = await response.json();
      if (!abort.signal.aborted) setSnapshot(result);
    }).catch(failure => { if (!abort.signal.aborted) setError(failure.message); });
    return () => abort.abort();
  }, []);

  const teams = snapshot?.teams || [];
  const [selected, setSelectedId] = useSnapshotTeam(teams);
  const observation = selected?.player_statistics;
  const players = observation?.players || selected?.players || [];
  const known = players.map(playerMatchMetrics).filter(metrics => metrics.played !== null);
  const played = known.reduce((sum, metrics) => sum + metrics.played, 0);
  const won = known.reduce((sum, metrics) => sum + metrics.won, 0);

  return (
    <>
      <h1>Player statistics</h1><p className="apa-muted">Compare individual performance across your synchronized teams.</p>
      {!snapshot && !error && <p role="status">Loading synchronized teams…</p>}
      {error && <p className="apa-error" role="alert">{error}</p>}
      {snapshot && !selected && <section className="apa-card"><p>No synchronized teams yet.</p><Link to="/team">Sync APA data</Link></section>}
      {selected && <section className="apa-card apa-player-stats">
        <TeamSelect id="stats-team" teams={teams} selectedId={selected.external_id} onChange={setSelectedId} />
        {!selected.in_latest_sync && <p className="apa-muted">Previously synchronized team · Last observed {new Date(selected.last_seen_at).toLocaleString()}.</p>}
        {observation ? <>
          <p className="apa-muted">APA team-roster statistics · Synced {new Date(observation.synced_at).toLocaleString()}. Not lifetime totals.</p>
          {observation.synced_at !== selected.last_seen_at && <p className="apa-muted">This statistics observation predates the most recent roster sync.</p>}
          <div className="apa-metrics apa-stats-summary">
            <section className="apa-card"><span className="apa-muted">Player matches</span><strong>{known.length ? played : "—"}</strong></section>
            <section className="apa-card"><span className="apa-muted">Player wins</span><strong>{known.length ? won : "—"}</strong></section>
            <section className="apa-card"><span className="apa-muted">Win rate</span><strong>{played > 0 ? `${(100 * won / played).toFixed(1)}%` : "—"}</strong></section>
          </div>
          <p className="apa-muted">{known.length} of {players.length} players have known match counts. These are individual player matches, not team match results.</p>
        </> : <p className="apa-muted">Match statistics have not been synchronized. On <Link to="/team">Teams</Link>, sync with Include player match statistics selected.</p>}
        <div className="apa-roster-form apa-stats-sort"><h2>Player performance</h2><label htmlFor="player-sort">Sort players</label><select id="player-sort" value={sort} onChange={event => setSort(event.target.value)}>{[["name", "Name (A–Z)"], ["skill_level", "Skill level"], ["played", "Matches played"], ["won", "Wins"], ["lost", "Losses"], ["winRate", "Win percentage"]].map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></div>
        <div className="apa-stat-table-wrap">
          <table className="apa-stat-table">
            <thead><tr><th scope="col">Player</th><th scope="col">SL</th><th scope="col">Played</th><th scope="col">Won</th><th scope="col">Lost</th><th scope="col">Win %</th></tr></thead>
            <tbody>{sortPlayers(players, sort).map((player, index) => {
              const metrics = playerMatchMetrics(player);
              return <tr key={index}><th scope="row">{player.name}</th><td><span className="apa-team-skill" data-level={player.skill_level ?? "unknown"}>{display(player.skill_level)}</span></td><td>{display(metrics.played)}</td><td className="apa-stat-wins">{display(metrics.won)}</td><td className="apa-stat-losses">{display(metrics.lost)}</td><td>{metrics.winRate == null ? "—" : <div className="apa-stat-rate"><strong>{metrics.winRate.toFixed(1)}%</strong><span className="apa-stat-track" aria-hidden="true"><span style={{ width: `${Math.max(0, Math.min(100, metrics.winRate))}%` }} /></span></div>}</td></tr>;
            })}</tbody>
          </table>
        </div>
        <p className="apa-muted">— means unavailable. Career and historical session statistics are not yet imported.</p>
      </section>}
      <p><Link to="/history">View archived team results</Link></p>
    </>
  );
}
