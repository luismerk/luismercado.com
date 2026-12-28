import type { LeagueSnapshot, SnapshotTeam } from "../types/apa.ts";
import type { LegacyHistoryTeam } from "../types/apaAnalytics.ts";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { rosterSummary } from "./rosterSummary";

const display = (value: number | null | undefined) => value ?? "—";

function LatestSession({ team }: { team: LegacyHistoryTeam }) {
  // The history API returns sessions newest first. Never substitute an
  // older non-empty value for an unknown metric in the latest session.
  const session = team.sessions[0];

  return (
    <section className="apa-card">
      <h2>{team.name}</h2>
      {!session ? (
        <p className="apa-muted">No saved session results for this team.</p>
      ) : (
        <>
          <p>
            <strong>
              {session.season.charAt(0).toUpperCase() + session.season.slice(1)} {session.year}
            </strong>
            <span className="apa-muted"> · Latest saved session</span>
          </p>
          <div className="apa-metrics">
            <div className="apa-card">
              <span className="apa-muted">Points</span>
              <strong>{display(session.session_points)}</strong>
            </div>
            <div className="apa-card">
              <span className="apa-muted">Matches</span>
              <strong>{display(session.matches_played)}</strong>
            </div>
            <div className="apa-card">
              <span className="apa-muted">Win rate</span>
              <strong>{session.win_rate == null ? "—" : `${session.win_rate}%`}</strong>
            </div>
          </div>
          <p>
            Won: {display(session.matches_won)} · Lost: {display(session.matches_lost)} · Tied:{" "}
            {display(session.matches_tied)}
          </p>
          <p>Division finish: {session.division_rank == null ? "—" : `#${session.division_rank}`}</p>
          <p className="apa-muted">
            {session.source === "manual" ? "Legacy manually recorded results" : "Saved results"} · Not a live update · —
            means unknown.
          </p>
        </>
      )}
    </section>
  );
}

function ArchivedTeamStats() {
  const [teams, setTeams] = useState<LegacyHistoryTeam[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const abort = new AbortController();
    fetch("/api/team-history", {
      credentials: "same-origin",
      cache: "no-store",
      signal: abort.signal,
      headers: { Accept: "application/json" },
    })
      .then(async (response) => {
        if (response.status === 401) {
          throw new Error("Your session expired. Sign in again.");
        }
        if (!response.ok) {
          throw new Error("Unable to load team statistics.");
        }
        const data: { teams: LegacyHistoryTeam[] } = await response.json();
        setTeams(data.teams);
      })
      .catch((failure) => {
        if (!abort.signal.aborted) {
          setError(failure.message);
        }
      });
    return () => abort.abort();
  }, []);

  return (
    <section aria-label="Archived team results">
      <div className="apa-roster-heading">
        <h2>Archived team results</h2>
        <Link to="/history" className="apa-link">
          Full history
        </Link>
      </div>
      <p className="apa-muted">Historical team results from previous sessions.</p>
      {error && (
        <p className="apa-error" role="alert">
          {error}
        </p>
      )}
      {teams === null && !error && <p role="status">Loading team statistics…</p>}
      {teams?.length === 0 && (
        <section className="apa-card">
          <p>No saved team results yet.</p>
        </section>
      )}
      {teams?.map((team) => (
        <LatestSession key={team.id} team={team} />
      ))}
    </section>
  );
}

function SynchronizedTeam({ team }: { team: SnapshotTeam }) {
  const summary = rosterSummary(team);
  const observation = team.player_statistics;
  return (
    <section className="apa-card">
      <h2>{team.name}</h2>
      <p className="apa-muted">
        {team.in_latest_sync ? "Current roster" : "Archived roster"} ·{" "}
        {new Date(team.last_seen_at ?? "").toLocaleString()}
      </p>
      <div className="apa-metrics">
        <div className="apa-card">
          <span className="apa-muted">Roster size</span>
          <strong>{summary.rosterSize}</strong>
        </div>
        <div className="apa-card">
          <span className="apa-muted">Average SL</span>
          <strong>{summary.averageSkill?.toFixed(1) ?? "—"}</strong>
        </div>
      </div>
      <p className="apa-muted">
        {summary.knownSkills} of {summary.rosterSize} skill levels known
      </p>
      {observation ? (
        <>
          <div className="apa-metrics">
            <div className="apa-card">
              <span className="apa-muted">Player matches</span>
              <strong>{display(summary.played)}</strong>
            </div>
            <div className="apa-card">
              <span className="apa-muted">Player wins</span>
              <strong>{display(summary.won)}</strong>
            </div>
            <div className="apa-card">
              <span className="apa-muted">Player win rate</span>
              <strong>{summary.winRate == null ? "—" : summary.winRate.toFixed(1) + "%"}</strong>
            </div>
          </div>
          <p className="apa-muted">
            {summary.knownStats} of {observation.players.length} observed players have match counts
            {" · Statistics synced "}
            {new Date(observation.synced_at ?? "").toLocaleString()}.{" "}
            {observation.synced_at !== team.last_seen_at && "Statistics predate the latest roster observation. "}
            Individual matches, not team results.
          </p>
        </>
      ) : (
        <p className="apa-muted">Player match statistics are not available yet.</p>
      )}
    </section>
  );
}

export default function DashboardTeamStats() {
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
      .then(async (response) => {
        if (!response.ok) {
          throw new Error("Unable to load synchronized teams.");
        }
        const result: LeagueSnapshot = await response.json();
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
  return (
    <>
      <section aria-label="Synchronized team summaries">
        <div className="apa-roster-heading">
          <h2>Your teams</h2>
          <Link to="/stats" className="apa-link">
            Player statistics
          </Link>
        </div>
        {error && (
          <p className="apa-error" role="alert">
            {error}
          </p>
        )}
        {!snapshot && !error && <p role="status">Loading teams…</p>}
        {snapshot?.teams.length === 0 && (
          <section className="apa-card">
            <p>No teams available yet.</p>
            <Link to="/team">View teams</Link>
          </section>
        )}
        {snapshot?.teams.map((team) => (
          <SynchronizedTeam key={team.external_id} team={team} />
        ))}
      </section>
      <ArchivedTeamStats />
    </>
  );
}
