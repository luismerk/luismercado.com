import { useState } from "react";
import { crossSessionEvidence } from "./historyEvidence";
import { Link } from "react-router-dom";
import { lineupCombinations } from "./lineupCombinations";

function RosterColumn({ name, players, statistics }) {
  const counts = new Map((statistics || []).filter(player => player.external_id).map(player => [player.external_id, player]));
  const combinations = lineupCombinations(players.map((player, id) => ({ ...player, id })));
  const totals = combinations.map(lineup => lineup.total_skill);
  return <div className="apa-scout-roster">
    <h3>{name}</h3>
    <p className="apa-muted">{players.length} players · {combinations.length} legal combinations{totals.length > 0 && ` · SL ${Math.min(...totals)}–${Math.max(...totals)}`}</p>
    <table className="apa-scout-table">
      <thead><tr><th scope="col">Player</th><th scope="col">SL</th><th scope="col">W/P</th><th scope="col">Win %</th></tr></thead>
      <tbody>{players.map((player, index) => {
        const stats = counts.get(player.external_id);
        const played = stats?.matches_played;
        const won = stats?.matches_won;
        const known = Number.isInteger(played) && Number.isInteger(won) && played >= won && won >= 0;
        return <tr key={player.external_id || index}><td>{player.name}</td><td>{player.skill_level ?? "—"}</td><td>{known ? `${won}/${played}` : "—"}</td><td>{known && played > 0 ? `${Math.round(100 * won / played)}%` : "—"}</td></tr>;
      })}</tbody>
    </table>
  </div>;
}

const historyStatus = {
  access_rejected: "History access rejected",
  legacy_history: "Legacy history unavailable",
  rate_limited: "Rate limited",
  unsupported_response: "Unsupported history response",
  unavailable: "History unavailable",
  complete: "Synced",
  token_expired: "Token expired"
};

function evidenceTone(wins, played) {
  if (!played) return "unknown";
  if (wins * 2 === played) return "even";
  return wins * 2 > played ? "positive" : "negative";
}

function HistoryEvidence({ team, opponent, teams, normalizedHistory }) {
  const [audit, setAudit] = useState(null);
  const [allLevels, setAllLevels] = useState(false);
  const players = [...(team.players || []), ...(opponent?.players || [])];
  const { entries, matchEntries } = crossSessionEvidence(teams, players, normalizedHistory);
  const imported = matchEntries.filter(entry => Array.isArray(entry.scores));
  const individualCount = imported.reduce((sum, entry) => sum + entry.scores.length / 2, 0);
  const failures = matchEntries.filter(entry => entry.status !== "complete");
  const rejected = entries.filter(({ history }) => history?.status === "access_rejected").length;
  const expired = entries.some(({ history }) => history?.status === "token_expired");
  return <section className="apa-history-evidence">
    <h3>Historical matchup evidence</h3>
    <p className="apa-muted">Career-wide imported results for the selected roster and upcoming opponent, including other teams and seasons. By default only matches played at each player’s current skill level count. The import totals below cover all loaded evidence, not just this roster.</p>
    <div className="apa-evidence-metrics" role="status">
      <div><strong>{imported.length}</strong><span>Loaded team matches</span></div>
      <div><strong>{individualCount}</strong><span>Loaded individual matchups</span></div>
      <div><strong>{failures.length}</strong><span>Failed attempts</span></div>
    </div>
    {failures.length > 0 && <p className="apa-muted">{Object.entries(failures.reduce((counts, entry) => ({ ...counts, [entry.status]: (counts[entry.status] || 0) + 1 }), {})).map(([status, count]) => `${historyStatus[status] || "Unknown status"}: ${count}`).join(" · ")}. Previously imported results are retained.</p>}
    {matchEntries.length === 0 && <p className="apa-muted">No finalized team match retrieval recorded yet. Synchronize with player statistics enabled.</p>}
    {team.match_history_diagnostics && <details className="apa-evidence-diagnostics"><summary>Synchronization details</summary><p role="status">Selected team schedule sync: {new Date(team.match_history_diagnostics.attempted_at).toLocaleString()} · {team.match_history_diagnostics.enabled ? "Enabled" : "Disabled"} · {team.match_history_diagnostics.schedule_available ? "Schedule available" : "Schedule unavailable"} · {team.match_history_diagnostics.scored_matches} match candidates eligible · {team.match_history_diagnostics.attempted_matches} attempted.</p></details>}
    {matchEntries.length === 0 && rejected > 0 && <p role="status">The previous player-history query was rejected for {rejected} of {entries.length} players. This does not invalidate synchronized rosters or schedules. The response does not establish whether the credential or history access is restricted.</p>}
    {matchEntries.length === 0 && expired && <p role="status">APA explicitly reported an expired token during history sync. Previously retrieved scores remain available.</p>}
    <label className="apa-confirm"><input type="checkbox" checked={allLevels} onChange={event => { setAllLevels(event.target.checked); setAudit(null); }} /> Include all historical personal skill levels</label>
    {!entries.length ? <p>No roster players available.</p> : <div className="apa-evidence-groups">
      {[{ name: team.name, rows: entries.slice(0, (team.players || []).filter(player => player.external_id).length) }, { name: opponent?.name || "Opponent", rows: entries.slice((team.players || []).filter(player => player.external_id).length) }].filter(group => group.rows.length).map((group, groupIndex) => <section key={groupIndex} className="apa-evidence-group">
        <h4>{group.name} <small>{group.rows.length} players</small></h4>
        <div className="apa-evidence-player-grid">{group.rows.map(({ player, history }, index) => {
          const current = (history?.scores || []).filter(score => allLevels || score.skill_level === player.skill_level);
          const wins = current.filter(score => score.won === true).length;
          return <article className="apa-evidence-player" key={player.external_id + ":" + index}>
            <header><div><strong>{player.name}</strong><small>SL {player.skill_level ?? "—"} · {current.length ? wins + "/" + current.length + " wins" : "No matching results"}</small></div>{current.length > 0 && <strong className="apa-evidence-rate" data-tone={evidenceTone(wins, current.length)}>{Math.round(100 * wins / current.length)}%</strong>}</header>
            <div className="apa-evidence-skill-grid">{[2, 3, 4, 5, 6, 7].map(sl => {
              const scores = current.filter(score => score.opponent_skill_level === sl);
              const won = scores.filter(score => score.won === true).length;
              return <button type="button" onClick={() => setAudit({ player, sl, scores })} key={sl} className="apa-evidence-skill" data-empty={!scores.length} data-tone={evidenceTone(won, scores.length)} title={scores.length ? won + " wins, " + (scores.length - won) + " losses" : "No imported matches"}><small>SL {sl}</small><strong>{scores.length ? won + "/" + scores.length : "—"}</strong>{scores.length > 0 && <span className="apa-evidence-track" aria-hidden="true"><span style={{ width: (100 * won / scores.length) + "%" }} /></span>}</button>;
            })}</div>
            <button type="button" className="apa-secondary" onClick={() => setAudit({ player, scores: current })}>View {current.length} contributing matches</button>
            {history?.status !== "complete" && <small className="apa-muted">{historyStatus[history?.status] || (matchEntries.length ? "No imported results" : "Not synced")}</small>}
          </article>;
        })}</div>
      </section>)}
    </div>}
    <div className="apa-evidence-legend"><span data-tone="positive">Above 50%</span><span data-tone="even">50%</span><span data-tone="negative">Below 50%</span><span data-tone="unknown">No data</span></div>
    <p className="apa-muted">Records show wins / matches at the player's current skill level. Missing data is not a loss.</p>
  </section>;
}

export default function OpponentComparison({ team, match, teams = [team], normalizedHistory = {} }) {
  const side = [match.home, match.away].find(entry => entry && entry.external_id !== team.external_id);
  const opponent = side && team.opponent_rosters?.[side.external_id];
  const status = { access_rejected: "APA rejected access to this opponent roster.", rate_limited: "APA rate limited the opponent request.", unsupported_response: "APA returned an unsupported opponent roster response.", unavailable: "APA opponent retrieval was unavailable.", roster_only: "Opponent roster synchronized; statistics unavailable." }[opponent?.sync_status];
  return <section className="apa-card apa-scout">
    <h2>Matchup comparison</h2>
    <div className="apa-scout-grid">
      <RosterColumn name={team.name} players={team.players || []} statistics={team.player_statistics?.players} />
      {opponent?.players?.length ? <RosterColumn name={opponent.name || side.name} players={opponent.players || []} statistics={opponent.player_statistics} /> : <div><h3>{side?.name || "Opponent unavailable"}</h3><p>No synchronized opponent roster. <Link to="/team">Synchronize teams</Link>.</p><p className="apa-muted">Scouting currently targets the next scheduled opponent.</p></div>}
    </div>
    <HistoryEvidence team={team} opponent={opponent} teams={teams} normalizedHistory={normalizedHistory} />
    {status && <p role="status">{status}{opponent?.attempted_at && ` Last attempt: ${new Date(opponent.attempted_at).toLocaleString()}.`}</p>}
    <p className="apa-muted">Own roster observed {new Date(team.last_seen_at).toLocaleString()}.{team.player_statistics?.synced_at && ` Own statistics observed ${new Date(team.player_statistics.synced_at).toLocaleString()}.`}{opponent?.synced_at && ` Opponent observed ${new Date(opponent.synced_at).toLocaleString()}.`} W/P = wins/played. Unknown values are not zero. Combinations assume all players available and do not predict outcomes.</p>
  </section>;
}
