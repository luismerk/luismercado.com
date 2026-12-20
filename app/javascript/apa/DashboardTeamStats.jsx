import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

const display = (value) => value ?? "—";

function LatestSession({ team }) {
  // The history API returns sessions newest first. Never substitute an
  // older non-empty value for an unknown metric in the latest session.
  const session = team.sessions[0];

  return (
    <section className="apa-card">
      <h2>{team.name}</h2>
      {!session ? <p className="apa-muted">No saved session results for this team.</p> : (
        <>
          <p>
            <strong>{session.season.charAt(0).toUpperCase() + session.season.slice(1)} {session.year}</strong>
            <span className="apa-muted"> · Latest saved session</span>
          </p>
          <div className="apa-metrics">
            <div className="apa-card"><span className="apa-muted">Points</span><strong>{display(session.session_points)}</strong></div>
            <div className="apa-card"><span className="apa-muted">Matches</span><strong>{display(session.matches_played)}</strong></div>
            <div className="apa-card"><span className="apa-muted">Win rate</span><strong>{session.win_rate == null ? "—" : `${session.win_rate}%`}</strong></div>
          </div>
          <p>Won: {display(session.matches_won)} · Lost: {display(session.matches_lost)} · Tied: {display(session.matches_tied)}</p>
          <p>Division finish: {session.division_rank == null ? "—" : `#${session.division_rank}`}</p>
          <p className="apa-muted">{session.source === "manual" ? "Legacy manually recorded results" : "Saved results"} · Not a live update · — means unknown.</p>
        </>
      )}
    </section>
  );
}

export default function DashboardTeamStats() {
  const [teams, setTeams] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const abort = new AbortController();
    fetch("/api/team-history", { credentials: "same-origin", cache: "no-store", signal: abort.signal, headers: { Accept: "application/json" } })
      .then(async (response) => {
        if (response.status === 401) throw new Error("Your session expired. Sign in again.");
        if (!response.ok) throw new Error("Unable to load team statistics.");
        setTeams((await response.json()).teams);
      })
      .catch((failure) => { if (!abort.signal.aborted) setError(failure.message); });
    return () => abort.abort();
  }, []);

  return (
    <section aria-label="Team statistics">
      <div className="apa-roster-heading">
        <h2>Team statistics</h2>
        <Link to="/history" className="apa-link">Full history</Link>
      </div>
      <p className="apa-muted">Historical team results. Automatic APA synchronization is not connected yet.</p>
      {error && <p className="apa-error" role="alert">{error}</p>}
      {teams === null && !error && <p role="status">Loading team statistics…</p>}
      {teams?.length === 0 && <section className="apa-card"><p>No saved team results yet.</p></section>}
      {teams?.map((team) => <LatestSession key={team.id} team={team} />)}
    </section>
  );
}
