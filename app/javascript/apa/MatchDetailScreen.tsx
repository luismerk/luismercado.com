import type { ScheduleMatch } from "../types/apa.ts";
import { isInteger, timestamp } from "../types/apa.ts";
import { Link, useParams } from "react-router-dom";
import { useScheduleSnapshot } from "./ScheduleScreen";
import { dashboardResults } from "./homeDashboard";
import { useHistoricalProfile } from "./HistoricalMatches";
import { matchScoreRows } from "./matchDetails";

function Player({ name, alias, skill }: { name?: string | null; alias?: string | null; skill?: number | null }) {
  return (
    <>
      <span className="apa-team-skill" data-level={skill ?? "unknown"}>
        {skill ?? "—"}
      </span>{" "}
      {alias ? (
        <Link to={"/players/" + encodeURIComponent(alias)}>{name || "Unknown player"}</Link>
      ) : (
        name || "Unknown player"
      )}
    </>
  );
}

export default function MatchDetailScreen({ captainTools }: { captainTools?: boolean }) {
  const { teamId, matchId } = useParams();
  const { snapshot, error } = useScheduleSnapshot();
  const liveTeam = snapshot?.teams?.find((row) => row.external_id === teamId);
  const liveMatch = liveTeam?.schedule?.matches?.find((row) => row.external_id === matchId);
  const { profile, error: historyError } = useHistoricalProfile(snapshot && !liveMatch ? teamId : null);
  const historical = profile?.matches?.find((row) => row.external_id === matchId);
  const team = liveMatch
    ? liveTeam
    : profile
      ? { name: profile.name, external_id: teamId ?? profile.external_id, in_latest_sync: false }
      : null;
  const own = team ? { name: team.name, external_id: team.external_id } : null;
  const rival = historical ? { name: historical.opponent_name, external_id: historical.opponent_external_id } : null;
  const known = isInteger(historical?.points) && isInteger(historical?.opponent_points);
  const match: ScheduleMatch | null =
    liveMatch ||
    (historical
      ? {
          ...historical,
          home: historical.home ? own : rival,
          away: historical.home ? rival : own,
          status: known ? "COMPLETED" : null,
          scored: known,
          scores: {
            home: historical.home ? historical.points : historical.opponent_points,
            away: historical.home ? historical.opponent_points : historical.points,
          },
        }
      : null);
  if (error) {
    return <p role="alert">{error}</p>;
  }
  if (!snapshot) {
    return <p role="status">Loading match…</p>;
  }
  if (!liveMatch && !profile && !historyError) {
    return <p role="status">Loading historical match…</p>;
  }
  if (!match || !team || !teamId || !matchId) {
    return (
      <section className="apa-card">
        <h1>Match unavailable</h1>
        <Link to="/matches">Back to matches</Link>
      </section>
    );
  }
  const home = match.home?.external_id === teamId;
  const opponent = home ? match.away : match.home;
  const bye = opponent?.name?.trim().toLowerCase() === "bye";
  const result =
    liveMatch && liveTeam
      ? dashboardResults(liveTeam).find((row) => row.external_id === matchId)
      : isInteger(historical?.points) && isInteger(historical?.opponent_points)
        ? {
            points: historical.points,
            against: historical.opponent_points,
            outcome:
              historical.points > historical.opponent_points
                ? ("W" as const)
                : historical.points < historical.opponent_points
                  ? ("L" as const)
                  : ("T" as const),
          }
        : null;
  const completed = match.status === "COMPLETED" || match.scored === true;
  const upcoming = timestamp(match.starts_at) >= Date.now() && !completed;
  const rows = liveMatch
    ? matchScoreRows(snapshot.history_evidence, teamId, matchId)
    : [...(profile?.individual_results?.[matchId] || [])].sort((a, b) => a.match_position - b.match_position);
  const roster = liveMatch && opponent ? liveTeam?.opponent_rosters?.[opponent.external_id]?.players || [] : [];
  return (
    <div className="apa-match-detail">
      <Link to="/matches">‹ Back to matches</Link>
      <section className="apa-card apa-home-hero">
        <span className="apa-home-eyebrow">
          {match.week != null ? "Week " + match.week + " · " : ""}
          {completed ? "Completed match" : upcoming ? "Upcoming match" : "Match details"}
        </span>
        <h1>
          {team.name} vs {opponent?.name || "Unknown opponent"}
        </h1>
        {result && (
          <div className="apa-match-detail-score">
            <strong>
              {result.points} – {result.against}
            </strong>
            <span data-outcome={result.outcome}>{{ W: "Win", L: "Loss", T: "Tie" }[result.outcome]}</span>
          </div>
        )}
        <p>
          {match.starts_at ? new Date(match.starts_at).toLocaleString() : "Date unavailable"} · {home ? "Home" : "Away"}
          {match.venue ? " · " + match.venue : ""}
        </p>
        {bye && <p>Bye week — no opponent lineup.</p>}
        {captainTools && upcoming && !bye && team.in_latest_sync !== false && (
          <div className="apa-dashboard-actions">
            <Link to={"/lineups?team=" + encodeURIComponent(teamId) + "&match=" + encodeURIComponent(matchId)}>
              Plan lineup
            </Link>
          </div>
        )}
      </section>
      {!bye &&
        (completed || rows.length > 0 ? (
          <section className="apa-card">
            <h2>Individual match results</h2>
            {rows.length ? (
              <>
                <div className="apa-stat-table-wrap">
                  <table className="apa-scout-table">
                    <thead>
                      <tr>
                        {["Match", "Our player", "Opponent", "Racks", "Points", "Result"].map((label) => (
                          <th key={label} scope="col">
                            {label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row) => (
                        <tr key={row.match_position}>
                          <td>{row.match_position}</td>
                          <th scope="row">
                            <Player name={row.player_name} alias={row.alias_external_id} skill={row.skill_level} />
                          </th>
                          <td>
                            <Player
                              name={row.opponent_name}
                              alias={row.opponent_alias_external_id}
                              skill={row.opponent_skill_level}
                            />
                          </td>
                          <td>
                            {row.racks_won ?? "—"}–{row.opponent_racks_won ?? "—"}
                          </td>
                          <td>
                            {row.points ?? "—"}–{row.opponent_points ?? "—"}
                          </td>
                          <td data-outcome={row.won === true ? "W" : row.won === false ? "L" : ""}>
                            {row.won === true ? "Win" : row.won === false ? "Loss" : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="apa-muted">
                  {rows.length} of 5 individual positions available. Team totals may include bonus points.
                </p>
              </>
            ) : (
              <p>Individual scores are not available yet.</p>
            )}
          </section>
        ) : (
          <section className="apa-card">
            <h2>Opponent roster</h2>
            {roster.length ? (
              <div className="apa-team-player-grid">
                {roster.map((player, i) => (
                  <article className="apa-team-player-card" key={player.external_id || i}>
                    <Player name={player.name} alias={player.alias_external_id} skill={player.skill_level} />
                  </article>
                ))}
              </div>
            ) : (
              <p>Opponent roster unavailable.</p>
            )}
            <p className="apa-muted">Saved roster; actual attendance may differ.</p>
          </section>
        ))}
    </div>
  );
}
