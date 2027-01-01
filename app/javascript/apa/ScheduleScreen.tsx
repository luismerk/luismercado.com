import { isByeMatch } from "./byeMatch";
import { matchOutcome } from "./homeDashboard";
import type { LeagueSnapshot, ScheduleMatch, SnapshotTeam } from "../types/apa.ts";
import { isInteger, timestamp } from "../types/apa.ts";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import HistoricalMatches from "./HistoricalMatches";
import TeamSelect from "./TeamSelect";
import { useSnapshotTeam } from "./useSnapshotTeam";

export function useScheduleSnapshot() {
  const [snapshot, setSnapshot] = useState<LeagueSnapshot | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const abort = new AbortController();
    fetch("/api/league-snapshot", {
      credentials: "same-origin",
      cache: "no-store",
      signal: abort.signal,
      headers: { Accept: "application/json" },
    })
      .then(async (response): Promise<LeagueSnapshot> => {
        if (!response.ok) {
          throw new Error("Unable to load your schedule.");
        }
        return response.json();
      })
      .then((result) => {
        if (!abort.signal.aborted) {
          setSnapshot(result);
        }
      })
      .catch((failure) => {
        if (!abort.signal.aborted) {
          setError(failure.message);
        }
      });
    return () => abort.abort();
  }, []);
  return { snapshot, error };
}

function MatchDetails({ match, team }: { match: ScheduleMatch; team: SnapshotTeam }) {
  const home = match.home?.external_id === team.external_id;
  const opponent = home ? match.away : match.home;
  return (
    <>
      <h3>{opponent?.name || "Opponent unavailable"}</h3>
      <p>
        {match.starts_at ? new Date(match.starts_at).toLocaleString() : "Date unavailable"} · {home ? "Home" : "Away"}
      </p>
      <p>
        {match.venue || "Venue unavailable"} · {match.status || "Status unavailable"}
      </p>
      {match.week != null && <p className="apa-muted">Week {match.week}</p>}
    </>
  );
}

function finalResult(match: ScheduleMatch, team: SnapshotTeam) {
  if (isByeMatch(match) || match.status !== "COMPLETED" || match.scored !== true) {
    return null;
  }
  const { home, away } = match.scores || {};
  if (!isInteger(home) || home < 0 || !isInteger(away) || away < 0) {
    return null;
  }
  if (!match.home || !match.away) {
    return null;
  }
  const ours = match.home.external_id === team.external_id ? home : away;
  const theirs = match.home.external_id === team.external_id ? away : home;
  return { ours, theirs, outcome: matchOutcome(ours, theirs) };
}

function MatchResult({ result }: { result: NonNullable<ReturnType<typeof finalResult>> }) {
  const label = { W: "Win", L: "Loss", T: "Tie" }[result.outcome];
  return (
    <strong
      className={`apa-match-action apa-match-result apa-match-result-${result.outcome.toLowerCase()}`}
      title={label}
    >
      <svg
        aria-hidden="true"
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="12" cy="12" r="9" />
        <path d={{ W: "m8 12 3 3 5-6", L: "m9 9 6 6m0-6-6 6", T: "M8 10h8M8 14h8" }[result.outcome]} />
      </svg>
      <span aria-label={`${label}, ${result.ours} to ${result.theirs}`}>
        {result.ours}–{result.theirs}
      </span>
    </strong>
  );
}

function MatchRow({ match, team }: { match: ScheduleMatch; team: SnapshotTeam }) {
  const home = match.home?.external_id === team.external_id;
  const opponent = home ? match.away : match.home;
  const result = finalResult(match, team);
  const date = match.starts_at ? new Date(match.starts_at) : null;
  return (
    <li className="apa-match-row">
      <span className="apa-match-week">{match.week != null ? `Wk ${match.week}` : "—"}</span>
      <strong className="apa-match-opponent">
        <Link to={"/matches/" + encodeURIComponent(team.external_id) + "/" + encodeURIComponent(match.external_id)}>
          {opponent?.name || "Opponent unavailable"}
        </Link>
      </strong>
      <span className="apa-match-date">
        {date ? (
          <time dateTime={match.starts_at ?? undefined}>
            {date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })} ·{" "}
            {date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}
          </time>
        ) : (
          "Date unavailable"
        )}
      </span>
      <span className="apa-match-venue">
        {home ? "Home" : "Away"} · {match.venue || "Venue unavailable"}
      </span>
      <span className="apa-match-status">{isByeMatch(match) ? "Bye week" : match.status || "Status unavailable"}</span>
      {result && <MatchResult result={result} />}
    </li>
  );
}

export default function ScheduleScreen() {
  const { snapshot, error } = useScheduleSnapshot();
  const teams = snapshot?.teams || [];
  const [selected, choose] = useSnapshotTeam(teams);
  const { schedule, upcoming, other, results, wins, losses, ties } = scheduleModel(selected);
  return (
    <div className="apa-schedule-screen">
      <h1>Matches</h1>
      <p className="apa-muted">Upcoming fixtures and completed results. Select an opponent to view match details.</p>
      {error && (
        <p className="apa-error" role="alert">
          {error}
        </p>
      )}
      {!snapshot && !error && <p>Loading schedule…</p>}
      {snapshot && !selected && (
        <p>
          No teams available. <Link to="/team">View teams</Link>
        </p>
      )}
      {selected && (
        <section className="apa-card apa-schedule-toolbar">
          <TeamSelect id="schedule-team" teams={teams} selectedId={selected.external_id} onChange={choose} />
          <p className="apa-muted">
            {schedule
              ? "Schedule updated " + new Date(schedule.synced_at ?? "").toLocaleString()
              : "Schedule unavailable."}
          </p>
        </section>
      )}
      {schedule && (
        <div className="apa-schedule-summary apa-muted">
          {results.length ? (
            <>
              <strong>
                {wins}W · {losses}L · {ties}T
              </strong>
              <span> · {Math.round((100 * wins) / results.length)}% wins</span>
            </>
          ) : (
            "No confirmed final scores available."
          )}
        </div>
      )}
      {selected &&
        schedule &&
        (
          [
            ["Upcoming matches", upcoming],
            ["Past and other matches", other],
          ] as const
        ).map(([title, rows]) => (
          <section className="apa-card apa-schedule-list" key={title}>
            <div className="apa-schedule-heading">
              <h2>{title}</h2>
              <span className="apa-muted">{rows.length} matches</span>
            </div>
            {!rows.length && <p>No matches available.</p>}
            {!!rows.length && (
              <ul className="apa-match-list">
                {rows.map((match) => (
                  <MatchRow key={match.external_id} match={match} team={selected} />
                ))}
              </ul>
            )}
          </section>
        ))}
      <HistoricalMatches />
    </div>
  );
}

export function NextMatch() {
  const { snapshot, error } = useScheduleSnapshot();
  const [team, choose] = useSnapshotTeam(snapshot?.teams || []);
  const matches = team?.schedule?.matches || [];
  const next = matches
    .filter(
      (match) =>
        match.starts_at &&
        Date.parse(match.starts_at) >= Date.now() &&
        match.status !== "COMPLETED" &&
        match.scored !== true,
    )
    .sort((a, b) => timestamp(a.starts_at) - timestamp(b.starts_at))[0];
  const recent = team
    ? [...matches]
        .sort((a, b) => Date.parse(b.starts_at || "0") - Date.parse(a.starts_at || "0"))
        .filter((match) => finalResult(match, team))
        .slice(0, 4)
    : [];
  return (
    <div className="apa-home-match-grid">
      <section className="apa-card apa-next apa-home-hero">
        <div className="apa-home-hero-top">
          <h2>Next match</h2>
          {team && (
            <TeamSelect id="home-team" teams={snapshot?.teams ?? []} selectedId={team.external_id} onChange={choose} />
          )}
        </div>
        <NextMatchStatus error={error} snapshot={snapshot} next={next} team={team} />
        <Link to="/matches">View match schedule</Link>
      </section>
      <section className="apa-card apa-home-recent">
        <div className="apa-home-hero-top">
          <h2>Recent results</h2>
          <Link to="/matches">All matches</Link>
        </div>
        {recent.length && team ? (
          <ul>
            {recent.map((match) => {
              const result = finalResult(match, team);
              return (
                <li key={match.external_id}>
                  <span>
                    {(match.home?.external_id === team.external_id ? match.away : match.home)?.name ||
                      "Opponent unavailable"}
                  </span>
                  {result && <MatchResult result={result} />}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="apa-muted">No confirmed final scores available.</p>
        )}
      </section>
    </div>
  );
}

function NextMatchStatus({
  error,
  snapshot,
  next,
  team,
}: {
  error: string;
  snapshot: LeagueSnapshot | null;
  next: ScheduleMatch | undefined;
  team: SnapshotTeam | undefined;
}) {
  if (error) {
    return <p role="alert">{error}</p>;
  }
  if (!snapshot) {
    return <p role="status">Loading schedule…</p>;
  }
  if (next && team) {
    return <MatchDetails match={next} team={team} />;
  }
  return <p>{team?.schedule ? "No upcoming matches." : "Schedule unavailable."}</p>;
}

function scheduleModel(selected: import("../types/apa.ts").SnapshotTeam | undefined) {
  const schedule = selected?.schedule;
  const matches = [...(schedule?.matches || [])].sort(
    (a, b) => (a.starts_at ? Date.parse(a.starts_at) : Infinity) - (b.starts_at ? Date.parse(b.starts_at) : Infinity),
  );
  const upcoming = matches.filter(
    (match) => match.starts_at && Date.parse(match.starts_at) >= Date.now() && match.status !== "COMPLETED",
  );
  const other = matches.filter((match) => !upcoming.includes(match)).reverse();
  const results = selected
    ? matches.map((match) => finalResult(match, selected)).filter((result) => result !== null)
    : [];
  const wins = results.filter((result) => result.outcome === "W").length;
  const losses = results.filter((result) => result.outcome === "L").length;
  const ties = results.length - wins - losses;
  return { schedule, upcoming, other, results, wins, losses, ties };
}
