import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import MatchupMatrix from "./MatchupMatrix";
import OpponentComparison from "./OpponentComparison";
import TeamSelect from "./TeamSelect";
import { useSnapshotTeam } from "./useSnapshotTeam";
import { projectLineups } from "./lineupProjection";
import { crossSessionEvidence } from "./historyEvidence";
import { predictMatchup } from "./matchupPrediction";
import { filterLineups, lineupCombinations, knownSkill } from "./lineupCombinations";

async function readJson(path, signal) {
  const response = await fetch(path, { credentials: "same-origin", cache: "no-store", signal, headers: { Accept: "application/json" } });
  if (response.status === 401) throw new Error("Your session expired. Sign in again.");
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Unable to load lineups.");
  return result;
}

function TeamLineups({ team, match, teams, normalizedHistory }) {
  const [unavailable, setUnavailable] = useState([]);
  const [required, setRequired] = useState([]);
  const players = team.players.map((player, id) => ({ ...player, id: player.external_id || id }));
  const [preferred, setPreferred] = useState([]);
  const [message, setMessage] = useState("");
  const [ready, setReady] = useState(!match);
  const [saving, setSaving] = useState(false);
  const path = match && `/api/teams/${encodeURIComponent(team.external_id)}/matches/${encodeURIComponent(match.external_id)}/plan`;
  const identifiable = players.every(player => typeof player.id === "string");
  useEffect(() => {
    if (!path) return;
    const abort = new AbortController();
    readJson(path, abort.signal).then(plan => {
      if (abort.signal.aborted) return;
      setUnavailable(Object.keys(plan.availability).filter(id => plan.availability[id] === "unavailable"));
      setRequired(plan.required_player_ids);
      setPreferred(plan.lineup_player_ids);
      setReady(true);
    }).catch(error => { if (!abort.signal.aborted) setMessage(error.message); });
    return () => abort.abort();
  }, [path]);

  async function save() {
    setSaving(true);
    setMessage("");
    try {
      const availability = Object.fromEntries(players.map(player => [player.id, unavailable.includes(player.id) ? "unavailable" : "available"]));
      const response = await fetch(path, { method: "PUT", credentials: "same-origin", headers: { "Content-Type": "application/json", Accept: "application/json", "X-CSRF-Token": document.querySelector('meta[name="csrf-token"]')?.content || "" }, body: JSON.stringify({ availability, required_player_ids: required, lineup_player_ids: preferred }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to save plan.");
      setMessage("Match plan saved.");
    } catch (error) { setMessage(error.message); }
    finally { setSaving(false); }
  }

  function toggleAvailability(id) {
    setUnavailable((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
    setRequired((current) => current.filter((item) => item !== id));
  }

  function toggleRequired(id) {
    setRequired((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  }

  if (!players.length) return <section className="apa-card"><p>This team has no synchronized roster. <Link to="/team">View teams</Link>.</p></section>;
  if (players.length > 8) return <section className="apa-card"><p>This roster exceeds the supported eight-player roster size.</p></section>;

  if (match && !identifiable) return <section className="apa-card"><p>Synchronize your roster to obtain player identifiers before saving match plans.</p><Link to="/team">View teams</Link></section>;
  if (match && !ready) return <p role="status">{message || "Loading match plan…"}</p>;
  const playerById = new Map(players.map((player) => [player.id, player]));
  const legal = filterLineups(players, unavailable, required);
  const side = match && [match.home,match.away].find(entry => entry && entry.external_id !== team.external_id);
  const opponents = (side && team.opponent_rosters?.[side.external_id]?.players || []).filter(knownSkill).map((player,id)=>({...player,id}));
  const opposingLineups = lineupCombinations(opponents);
  const histories = new Map(crossSessionEvidence(teams || [team],players,normalizedHistory).entries.map(({player,history})=>[player.id,history?.scores || []]));
  const cutoff = Date.parse(match?.starts_at);
  const asOf = Number.isFinite(cutoff) ? Math.min(cutoff,Date.now()) : Date.now();
  const predictions = new Map(players.filter(knownSkill).map(player=>[player.id,new Map(opponents.map(other=>[other.id,predictMatchup(player,other,histories.get(player.id),{asOf})]))]));
  const hasEvidence = [...predictions.values()].some(row=>[...row.values()].some(p=>p.pointsSampleSize>0));
  const candidates = hasEvidence ? projectLineups(legal,opposingLineups,predictions) : legal;
  const projected = Boolean(candidates[0]?.projection);
  const available = players.filter((player) => knownSkill(player) && !unavailable.includes(player.id)).length;

  return (
    <>
      <section className="apa-card apa-lineup-availability">
        <h2>Match-night availability</h2>
        <div className="apa-lineup-summary"><span><strong>{available}</strong> Eligible</span><span><strong>{required.length}</strong> Must play</span><span><strong>{candidates.length}</strong> Valid lineups</span></div>
        <p className="apa-muted">Everyone is available by default. Uncheck absent players or mark must-play players. Unknown skill levels are excluded.</p>
        <div className="apa-roster-form apa-lineup-availability-grid">
          {players.map((player) => (
            <fieldset key={player.id} className="apa-lineup-player" data-unavailable={unavailable.includes(player.id)} data-required={required.includes(player.id)}>
              <legend>{player.name}</legend><span className="apa-team-skill" data-level={player.skill_level} aria-label={`Skill level ${player.skill_level ?? "unknown"}`}>{player.skill_level ?? "?"}</span>
              <label className="apa-confirm"><input type="checkbox" checked={!unavailable.includes(player.id)} onChange={() => { toggleAvailability(player.id); setPreferred([]); }} /> Available</label>
              <label className="apa-confirm">
                <input type="checkbox" checked={required.includes(player.id)}
                  disabled={!knownSkill(player) || unavailable.includes(player.id)}
                  onChange={() => { toggleRequired(player.id); setPreferred([]); }} /> Must play
              </label>
            </fieldset>
          ))}
          <div className="apa-roster-actions"><button type="button" className="apa-secondary" onClick={() => { setUnavailable([]); setRequired([]); setPreferred([]); }}>Reset availability</button></div>
        </div>
      </section>
      {match && <MatchupMatrix team={team} match={match} teams={teams} normalizedHistory={normalizedHistory} players={players.filter(player => knownSkill(player) && !unavailable.includes(player.id))} />}
      <section className="apa-card apa-lineup-results" aria-live="polite">
        {match && <><button type="button" disabled={saving} onClick={save}>Save match plan</button>{message && <p role="status">{message}</p>}{preferred.length > 0 && !candidates.some(lineup => lineup.player_ids.length === preferred.length && lineup.player_ids.every(id => preferred.includes(id))) && <p role="alert">Saved lineup no longer fits the current roster or selections. <button type="button" onClick={() => setPreferred([])}>Clear lineup</button></p>}</>}
        <h2>{candidates.length} valid skill combinations</h2>
        <p className="apa-muted">{available} available with known skill levels · {required.length} required · {projected ? "ranked by average projected APA points." : "sorted by highest combined skill; insufficient opponent lineup or points evidence."}</p>
        {projected && <p className="apa-muted">All {opposingLineups.length} legal opposing lineups and their pairings are equally weighted. Unknown matchups use a neutral 1.5-point prior. Best and worst are extremes of projected scores, not actual score bounds. Bonus points excluded; opponent attendance and captain decisions are unknown.</p>}
        {candidates.length === 0 && <p>No full five-player lineup fits these selections. Check availability, required players, and saved skill levels. Short-handed matches and local eligibility rules require separate checks.</p>}
        <div className="apa-lineup-candidate-grid">{candidates.map((lineup) => (
          <section className="apa-card apa-roster-preview apa-lineup-candidate" data-preferred={lineup.player_ids.every(id => preferred.includes(id))} key={lineup.player_ids.join("-")}>
            <h3><strong>{lineup.total_skill}<small>/23</small></strong><span>{lineup.seniors} senior {lineup.seniors === 1 ? "player" : "players"}</span></h3><div className="apa-lineup-budget" aria-hidden="true"><span style={{ width: (100 * lineup.total_skill / 23) + "%" }} /></div>
            {lineup.projection && <div className="apa-evidence-metrics"><div><strong>{lineup.projection.average.toFixed(2)}</strong><span>Average points</span></div><div><strong>{lineup.projection.worst.toFixed(2)}–{lineup.projection.best.toFixed(2)}</strong><span>Scenario range</span></div><div><strong>{Math.round(lineup.projection.coverage*100)}%</strong><span>Points evidence coverage</span></div></div>}
            <p className="apa-muted">{lineup.remaining_skill} skill points remaining</p>
            {match && <button type="button" aria-pressed={lineup.player_ids.every(id => preferred.includes(id))} onClick={() => setPreferred(lineup.player_ids)}>{lineup.player_ids.every(id => preferred.includes(id)) ? "Preferred lineup" : "Select lineup"}</button>}
            <ul>
              {lineup.player_ids.map((id) => {
                const player = playerById.get(id);
                return <li key={id}><span>{player.name}</span><span className="apa-team-skill" data-level={player.skill_level} aria-label={`Skill level ${player.skill_level}`}>{player.skill_level}</span></li>;
              })}
            </ul>
          </section>
        ))}</div>
      </section>
    </>
  );
}

export default function LineupsScreen() {
  const [snapshot, setSnapshot] = useState(null);
  const teams = snapshot?.teams || [];
  const [search, setSearch] = useSearchParams();
  const [defaultTeam, setSelectedId] = useSnapshotTeam(teams);
  const selected = search.has("team") ? teams.find(team => team.external_id === search.get("team")) : defaultTeam;
  const matches = selected?.schedule?.matches || [];
  const match = search.has("match")
    ? matches.find(item => item.external_id === search.get("match"))
    : matches.filter(item => item.starts_at && Date.parse(item.starts_at) >= Date.now() && item.status !== "COMPLETED" && item.scored !== true)
      .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))[0];
  const [error, setError] = useState("");
  const planningClosed = selected && (!selected.in_latest_sync || (selected.schedule?.matches?.length > 0 && selected.schedule.matches.every(item => item.status === "COMPLETED" || item.scored === true)) || (match && (match.status === "COMPLETED" || match.scored === true)));

  useEffect(() => {
    const abort = new AbortController();
    readJson("/api/league-snapshot", abort.signal)
      .then(result => { if (!abort.signal.aborted) setSnapshot(result); })
      .catch((failure) => { if (!abort.signal.aborted) setError(failure.message); });
    return () => abort.abort();
  }, []);

  return (
    <>
      <header className="apa-lineup-heading"><span className="apa-home-eyebrow">Captain’s room / Match strategy</span><h1>Lineup planner</h1><div className="apa-lineup-rules"><span>5 players</span><span>23 skill cap</span><span>2 seniors max</span></div><details className="apa-muted"><summary>Planning rules and eligibility</summary>Full open 8-ball matches only. Uses synchronized APA roster levels, not live APA data. Confirm current skill levels and official match eligibility before playing. Selections are temporary unless saved for a scheduled match.</details></header>
      {error && <p className="apa-error" role="alert">{error}</p>}
      {snapshot === null && !error && <p>Loading your teams…</p>}
      {snapshot && teams.length === 0 && <section className="apa-card"><p>No synchronized teams yet.</p><Link to="/team">View teams</Link></section>}
      {selected && <>
        <section className="apa-card apa-lineup-toolbar">
          <TeamSelect id="lineup-team" teams={teams} selectedId={selected.external_id} onChange={id => { setSelectedId(id); setSearch({}); }} />
          <p className="apa-muted">{selected.in_latest_sync ? "Roster synchronized" : "Previously synchronized team · Last observed"} {new Date(selected.last_seen_at).toLocaleString()}</p>
        </section>
        {planningClosed ? <section className="apa-card"><p>Lineup planning is unavailable for completed matches or inactive team sessions. Historical results are preserved.</p><Link to="/matches">View schedule</Link></section> : search.has("match") && !match ? <p role="alert">Scheduled match not found. <Link to="/matches">View schedule</Link></p> : <>{match && <p>Planning week {match.week ?? "unknown"} · {match.starts_at ? new Date(match.starts_at).toLocaleString() : "Date unavailable"} · <Link to="/matches">Back to schedule</Link></p>}<TeamLineups key={`${selected.external_id}:${match?.external_id || ""}`} team={selected} match={match} teams={teams} normalizedHistory={snapshot.history_evidence} />{match ? <OpponentComparison team={selected} match={match} teams={teams} normalizedHistory={snapshot.history_evidence} /> : <section className="apa-card apa-scout"><h2>Matchup comparison</h2><p>No upcoming match synchronized for this team. <Link to="/team">Synchronize teams</Link> or <Link to="/matches">view schedule</Link>.</p></section>}</>}
      </>}
    </>
  );
}
