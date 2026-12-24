import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import TeamSelect from "./TeamSelect";
import { useSnapshotTeam } from "./useSnapshotTeam";

export function useScheduleSnapshot() {
  const [snapshot, setSnapshot] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const abort = new AbortController();
    fetch("/api/league-snapshot", { credentials: "same-origin", cache: "no-store", signal: abort.signal, headers: { Accept: "application/json" } })
      .then(async response => {
        if (!response.ok) throw new Error("Unable to load your schedule.");
        return response.json();
      })
      .then(result => { if (!abort.signal.aborted) setSnapshot(result); })
      .catch(failure => { if (!abort.signal.aborted) setError(failure.message); });
    return () => abort.abort();
  }, []);
  return { snapshot, error };
}

function MatchDetails({ match, team }) {
  const home = match.home?.external_id === team.external_id;
  const opponent = home ? match.away : match.home;
  return <>
    <h3>{opponent?.name || "Opponent unavailable"}</h3>
    <p>{match.starts_at ? new Date(match.starts_at).toLocaleString() : "Date unavailable"} · {home ? "Home" : "Away"}</p>
    <p>{match.venue || "Venue unavailable"} · {match.status || "Status unavailable"}</p>
    {match.week != null && <p className="apa-muted">Week {match.week}</p>}
  </>;
}

function finalResult(match, team) {
  if (match.status !== "COMPLETED" || match.scored !== true) return null;
  const { home, away } = match.scores || {};
  if (![home, away].every(value => Number.isInteger(value) && value >= 0)) return null;
  if (!match.home || !match.away) return null;
  const ours = match.home.external_id === team.external_id ? home : away;
  const theirs = match.home.external_id === team.external_id ? away : home;
  return { ours, theirs, outcome: ours > theirs ? "W" : ours < theirs ? "L" : "T" };
}

function MatchResult({ result }) {
  const label = { W: "Win", L: "Loss", T: "Tie" }[result.outcome];
  return <strong className={`apa-match-action apa-match-result apa-match-result-${result.outcome.toLowerCase()}`} title={label}>
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" />
      {result.outcome === "W" ? <path d="m8 12 3 3 5-6" /> : result.outcome === "L" ? <path d="m9 9 6 6m0-6-6 6" /> : <path d="M8 10h8M8 14h8" />}
    </svg>
    <span aria-label={`${label}, ${result.ours} to ${result.theirs}`}>{result.ours}–{result.theirs}</span>
  </strong>;
}

function MatchRow({ match, team, upcoming }) {
  const home = match.home?.external_id === team.external_id;
  const opponent = home ? match.away : match.home;
  const result = finalResult(match, team);
  const date = match.starts_at ? new Date(match.starts_at) : null;
  return <li className="apa-match-row">
    <span className="apa-match-week">{match.week != null ? `Wk ${match.week}` : "—"}</span>
    <strong className="apa-match-opponent">{opponent?.name || "Opponent unavailable"}</strong>
    <span className="apa-match-date">{date ? <time dateTime={match.starts_at}>{date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })} · {date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}</time> : "Date unavailable"}</span>
    <span className="apa-match-venue">{home ? "Home" : "Away"} · {match.venue || "Venue unavailable"}</span>
    <span className="apa-match-status">{match.status || "Status unavailable"}</span>
    {result && <MatchResult result={result} />}
    {upcoming && <Link className="apa-match-action" to={`/lineups?team=${encodeURIComponent(team.external_id)}&match=${encodeURIComponent(match.external_id)}`}>Plan lineup</Link>}
  </li>;
}

export default function ScheduleScreen() {
  const { snapshot, error } = useScheduleSnapshot();
  const teams = snapshot?.teams || [];
  const [selected, choose] = useSnapshotTeam(teams);
  const schedule = selected?.schedule;
  const matches = [...(schedule?.matches || [])].sort((a, b) => (a.starts_at ? Date.parse(a.starts_at) : Infinity) - (b.starts_at ? Date.parse(b.starts_at) : Infinity));
  const upcoming = matches.filter(match => match.starts_at && Date.parse(match.starts_at) >= Date.now() && match.status !== "COMPLETED");
  const other = matches.filter(match => !upcoming.includes(match)).reverse();
  const results = selected ? matches.map(match => finalResult(match, selected)).filter(Boolean) : [];
  const wins = results.filter(result => result.outcome === "W").length;
  const losses = results.filter(result => result.outcome === "L").length;
  const ties = results.length - wins - losses;
  return <div className="apa-schedule-screen">
    <h1>Match schedule</h1>
    {error && <p className="apa-error" role="alert">{error}</p>}
    {!snapshot && !error && <p>Loading schedule…</p>}
    {snapshot && !selected && <p>No synchronized teams. <Link to="/team">View teams</Link></p>}
    {selected && <section className="apa-card apa-schedule-toolbar">
      <TeamSelect id="schedule-team" teams={teams} selectedId={selected.external_id} onChange={choose} />
      <p className="apa-muted">{schedule ? "Schedule synchronized " + new Date(schedule.synced_at).toLocaleString() : "Schedule unavailable. Synchronize your teams to retrieve matches."}</p>
      <Link to="/team">Synchronize teams</Link>
    </section>}
    {schedule && <section className="apa-card apa-schedule-summary"><h2>Confirmed results</h2>{results.length ? <div className="apa-evidence-metrics">{[[wins,"Wins"],[losses,"Losses"],[ties,"Ties"],[Math.round(100 * wins / results.length) + "%","Win rate"]].map(([value,label]) => <div key={label}><strong>{value}</strong><span>{label}</span></div>)}</div> : <p className="apa-muted">No confirmed final scores synchronized.</p>}</section>}
    {schedule && [["Upcoming matches", upcoming], ["Past and other matches", other]].map(([title, rows]) => <section className="apa-card apa-schedule-list" key={title}>
      <div className="apa-schedule-heading"><h2>{title}</h2><span className="apa-muted">{rows.length} matches</span></div>
      {!rows.length && <p>No matches available.</p>}
      {!!rows.length && <ul className="apa-match-list">{rows.map(match => <MatchRow key={match.external_id} match={match} team={selected} upcoming={selected.in_latest_sync && upcoming.includes(match) && match.scored !== true} />)}</ul>}
    </section>)}
  </div>;
}

export function NextMatch() {
  const { snapshot, error } = useScheduleSnapshot();
  const [team, choose] = useSnapshotTeam(snapshot?.teams || []);
  const matches = team?.schedule?.matches || [];
  const next = matches.filter(match => match.starts_at && Date.parse(match.starts_at) >= Date.now() && match.status !== "COMPLETED" && match.scored !== true).sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))[0];
  const recent = team ? [...matches].sort((a, b) => Date.parse(b.starts_at || 0) - Date.parse(a.starts_at || 0)).filter(match => finalResult(match, team)).slice(0, 4) : [];
  return <div className="apa-home-match-grid">
    <section className="apa-card apa-next apa-home-hero">
      <div className="apa-home-hero-top"><h2>Next match</h2>{team && <TeamSelect id="home-team" teams={snapshot.teams} selectedId={team.external_id} onChange={choose} />}</div>
      {error ? <p role="alert">{error}</p> : !snapshot ? <p role="status">Loading schedule…</p> : next ? <>
        <MatchDetails match={next} team={team} />
        {team.in_latest_sync && <Link className="apa-home-primary" to={`/lineups?team=${encodeURIComponent(team.external_id)}&match=${encodeURIComponent(next.external_id)}`}>Plan matchup <span aria-hidden="true">›</span></Link>}
      </> : <p>{team?.schedule ? "No upcoming matches." : "Schedule unavailable. Synchronize your teams."}</p>}
      <Link to="/matches">View match schedule</Link>
    </section>
    <section className="apa-card apa-home-recent">
      <div className="apa-home-hero-top"><h2>Recent results</h2><Link to="/matches">All matches</Link></div>
      {recent.length ? <ul>{recent.map(match => <li key={match.external_id}><span>{(match.home?.external_id === team.external_id ? match.away : match.home)?.name || "Opponent unavailable"}</span><MatchResult result={finalResult(match, team)} /></li>)}</ul> : <p className="apa-muted">No confirmed final scores available.</p>}
    </section>
  </div>;
}
