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

export default function ScheduleScreen() {
  const { snapshot, error } = useScheduleSnapshot();
  const teams = snapshot?.teams || [];
  const [selected, choose] = useSnapshotTeam(teams);
  const schedule = selected?.schedule;
  const matches = [...(schedule?.matches || [])].sort((a, b) => (a.starts_at ? Date.parse(a.starts_at) : Infinity) - (b.starts_at ? Date.parse(b.starts_at) : Infinity));
  const upcoming = matches.filter(match => match.starts_at && Date.parse(match.starts_at) >= Date.now() && match.status !== "COMPLETED");
  const other = matches.filter(match => !upcoming.includes(match)).reverse();
  return <>
    <h1>Match schedule</h1>
    {error && <p className="apa-error" role="alert">{error}</p>}
    {!snapshot && !error && <p>Loading schedule…</p>}
    {snapshot && !selected && <p>No synchronized teams. <Link to="/team">View teams</Link></p>}
    {selected && <section className="apa-card">
      <TeamSelect id="schedule-team" teams={teams} selectedId={selected.external_id} onChange={choose} />
      <p className="apa-muted">{schedule ? "Schedule synchronized " + new Date(schedule.synced_at).toLocaleString() : "Schedule unavailable. Synchronize your teams to retrieve matches."}</p>
      <Link to="/team">Synchronize teams</Link>
    </section>}
    {schedule && [["Upcoming matches", upcoming], ["Past and other matches", other]].map(([title, rows]) => <section className="apa-card" key={title}>
      <h2>{title}</h2>
      {!rows.length && <p>No matches available.</p>}
      {rows.map(match => <section className="apa-card" key={match.external_id}>
        <MatchDetails match={match} team={selected} />
        {upcoming.includes(match) && <Link to={`/lineups?team=${encodeURIComponent(selected.external_id)}&match=${encodeURIComponent(match.external_id)}`}>Plan lineup</Link>}
      </section>)}
    </section>)}
  </>;
}

export function NextMatch() {
  const { snapshot, error } = useScheduleSnapshot();
  const [team] = useSnapshotTeam(snapshot?.teams || []);
  const next = (team?.schedule?.matches || []).filter(match => match.starts_at && Date.parse(match.starts_at) >= Date.now() && match.status !== "COMPLETED").sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))[0];
  return <section className="apa-card apa-next">
    <h2>Next match</h2>
    {team && <p className="apa-muted">{team.name}</p>}
    {error ? <p role="alert">{error}</p> : !snapshot ? <p>Loading schedule…</p> : next ? <MatchDetails match={next} team={team} /> : <p>{team?.schedule ? "No upcoming matches." : "Schedule unavailable. Synchronize your teams."}</p>}
    <Link to="/matches">View match schedule</Link>
  </section>;
}
