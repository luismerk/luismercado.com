import { timestamp } from "../types/apa.ts";
import { Link } from "react-router-dom";
import TeamSelect from "./TeamSelect";
import { useScheduleSnapshot } from "./ScheduleScreen";
import { useSnapshotTeam } from "./useSnapshotTeam";
import { dashboardResults, dashboardContributions } from "./homeDashboard";

export default function HomeDashboard({ captainTools }: { captainTools?: boolean }) {
  const { snapshot, error } = useScheduleSnapshot();
  const teams = snapshot?.teams || [];
  const current = teams.filter((team) => team.in_latest_sync !== false);
  const [team, choose] = useSnapshotTeam(current);
  if (error) {
    return <p role="alert">{error}</p>;
  }
  if (!snapshot) {
    return <p role="status">Loading dashboard…</p>;
  }
  if (!team) {
    return (
      <section className="apa-card">
        <h1>Your team dashboard</h1>
        <p>No current teams available.</p>
        <Link to="/team">View teams</Link>
      </section>
    );
  }
  const results = dashboardResults(team);
  const wins = results.filter((row) => row.outcome === "W").length;
  const losses = results.filter((row) => row.outcome === "L").length;
  const points = results.reduce((sum, row) => sum + row.points, 0);
  const { next, opponent, bye } = nextMatchDetails(team);
  const players = dashboardContributions(team, snapshot.history_evidence);
  return (
    <div className="apa-home apa-current-dashboard">
      <header className="apa-dashboard-heading">
        <div>
          <span className="apa-home-eyebrow">8-ball · Current team</span>
          <h1>{team.name}</h1>
        </div>
        <TeamSelect id="home-team" teams={current} selectedId={team.external_id} onChange={choose} />
      </header>
      <DashboardNextMatch next={next} bye={bye} opponent={opponent} team={team} captainTools={captainTools} />
      <section className="apa-card">
        <h2>Session overview</h2>
        <div className="apa-dashboard-metrics">
          {[
            ["Team points", results.length ? points : "—"],
            ["W–L–T", results.length ? wins + "–" + losses + "–" + (results.length - wins - losses) : "—"],
            ["Points / match", results.length ? (points / results.length).toFixed(1) : "—"],
            ["Matches played", results.length || "—"],
          ].map(([label, value]) => (
            <div key={label}>
              <span>{label}</span>
              <strong>{value}</strong>
            </div>
          ))}
        </div>
        <p className="apa-muted">Confirmed scores from the selected team schedule. Standings are not available here.</p>
      </section>
      <div className="apa-dashboard-columns">
        <RecentTeamForm results={results} team={team} />
        <PlayerContributions players={players} />
      </div>
      {snapshot.synced_at && (
        <p className="apa-muted">Saved APA data · Updated {new Date(snapshot.synced_at).toLocaleString()}</p>
      )}
    </div>
  );
}

function DashboardNextMatch({
  next,
  bye,
  opponent,
  team,
  captainTools,
}: {
  next: import("../types/apa.ts").ScheduleMatch;
  bye: boolean;
  opponent: import("../types/apa.ts").Nullable<import("../types/apa.ts").ScheduleSide> | undefined;
  team: import("../types/apa.ts").SnapshotTeam;
  captainTools: boolean | undefined;
}) {
  return (
    <section className="apa-card apa-home-hero">
      <div className="apa-home-hero-top">
        <h2>Next match</h2>
        {next?.week != null && <span>Week {next.week}</span>}
      </div>
      {next ? (
        <>
          <h3>{bye ? "Bye week" : opponent?.name || "Opponent unavailable"}</h3>
          <p>
            {new Date(timestamp(next.starts_at)).toLocaleString()} {next.venue && " · " + next.venue}
          </p>
        </>
      ) : (
        <p>{team.schedule ? "No upcoming matches." : "Schedule unavailable."}</p>
      )}
      <div className="apa-dashboard-actions">
        {next && (
          <Link to={"/matches/" + encodeURIComponent(team.external_id) + "/" + encodeURIComponent(next.external_id)}>
            Match details
          </Link>
        )}
        <Link to="/matches">Match schedule</Link>
        {captainTools && next && !bye && (
          <Link
            to={
              "/lineups?team=" + encodeURIComponent(team.external_id) + "&match=" + encodeURIComponent(next.external_id)
            }
          >
            Plan lineup
          </Link>
        )}
      </div>
    </section>
  );
}

function RecentTeamForm({
  results,
  team,
}: {
  results: {
    points: number;
    against: number;
    opponent: string | null;
    outcome: "W" | "L" | "T";
    external_id: import("../types/apa.ts").ExternalId;
    starts_at?: import("../types/apa.ts").Nullable<string>;
    status?: import("../types/apa.ts").Nullable<string>;
    scored?: import("../types/apa.ts").Nullable<boolean>;
    week?: import("../types/apa.ts").Nullable<number>;
    venue?: import("../types/apa.ts").Nullable<string>;
    home: import("../types/apa.ts").ScheduleSide;
    away: import("../types/apa.ts").ScheduleSide;
    scores: { home?: import("../types/apa.ts").Nullable<number>; away?: import("../types/apa.ts").Nullable<number> } & {
      home: number;
      away: number;
    };
  }[];
  team: import("../types/apa.ts").SnapshotTeam;
}) {
  return (
    <section className="apa-card">
      <div className="apa-home-hero-top">
        <h2>Recent team form</h2>
        <Link to="/matches">All matches</Link>
      </div>
      {results.length ? (
        <ul className="apa-dashboard-results">
          {results.slice(0, 5).map((row) => (
            <li key={row.external_id}>
              <Link to={"/matches/" + encodeURIComponent(team.external_id) + "/" + encodeURIComponent(row.external_id)}>
                {row.opponent || "Opponent unavailable"}
              </Link>
              <strong data-outcome={row.outcome}>
                {row.outcome} · {row.points}–{row.against}
              </strong>
            </li>
          ))}
        </ul>
      ) : (
        <p>No confirmed results yet.</p>
      )}
    </section>
  );
}

function PlayerContributions({
  players,
}: {
  players: {
    played: number;
    wins: number;
    points: number;
    form: ("W" | "L")[];
    external_id?: import("../types/apa.ts").Nullable<import("../types/apa.ts").ExternalId>;
    alias_external_id?: import("../types/apa.ts").Nullable<import("../types/apa.ts").ExternalId>;
    name: string;
    skill_level?: import("../types/apa.ts").Nullable<number>;
    provisional_skill?: boolean;
  }[];
}) {
  return (
    <section className="apa-card">
      <div className="apa-home-hero-top">
        <h2>Player contributions</h2>
        <Link to="/team">Roster</Link>
      </div>
      <div className="apa-stat-table-wrap">
        <table className="apa-scout-table">
          <thead>
            <tr>
              {["Player", "SL", "W–L", "PPM", "Form"].map((label) => (
                <th key={label}>{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {players.map((player, index) => (
              <tr key={player.external_id || index}>
                <th scope="row">
                  {player.alias_external_id ? (
                    <Link to={"/players/" + encodeURIComponent(player.alias_external_id)}>{player.name}</Link>
                  ) : (
                    player.name
                  )}
                </th>
                <td>{player.skill_level ?? "—"}</td>
                <td>{player.played ? player.wins + "–" + (player.played - player.wins) : "—"}</td>
                <td>{player.played ? (player.points / player.played).toFixed(1) : "—"}</td>
                <td>
                  <span className="apa-dashboard-form">
                    {player.form.length
                      ? player.form.map((outcome, i) => (
                          <span key={i} data-outcome={outcome}>
                            {outcome}
                          </span>
                        ))
                      : "—"}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="apa-muted">
        Imported individual results for this team only; latest first. Missing results are not losses.
      </p>
    </section>
  );
}

function nextMatchDetails(team: import("../types/apa.ts").SnapshotTeam) {
  const next = (team.schedule?.matches || [])
    .filter((row) => timestamp(row.starts_at) >= Date.now() && row.status !== "COMPLETED" && row.scored !== true)
    .sort((a, b) => timestamp(a.starts_at) - timestamp(b.starts_at))[0];
  const opponent = next && (next.home?.external_id === team.external_id ? next.away : next.home);
  const bye = opponent?.name?.trim().toLowerCase() === "bye";
  return { next, opponent, bye };
}
