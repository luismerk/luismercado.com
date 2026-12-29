import type { HistoricalMatch, HistoricalTeamProfile } from "../types/apaAnalytics.ts";
import type { ScheduleMatch, SnapshotTeam } from "../types/apa.ts";
import { isInteger, timestamp } from "../types/apa.ts";
import { Link, useParams } from "react-router-dom";
import { useScheduleSnapshot } from "./ScheduleScreen";
import { dashboardResults, matchOutcome } from "./homeDashboard";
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
  const { liveTeam, liveMatch } = findLiveMatch(snapshot, teamId, matchId);
  const { profile, error: historyError } = useHistoricalProfile(snapshot && !liveMatch ? teamId : null);
  const historical = profile?.matches?.find((row) => row.external_id === matchId);
  const team = matchTeam(liveMatch, liveTeam, profile, teamId);
  const match = liveMatch || historicalSchedule(historical, team);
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
  return (
    <MatchDetailContent
      {...{ match, team, teamId, matchId, snapshot, liveMatch, liveTeam, historical, profile, captainTools }}
    />
  );
}
function MatchDetailContent({
  match,
  team,
  teamId,
  matchId,
  snapshot,
  liveMatch,
  liveTeam,
  historical,
  profile,
  captainTools,
}: {
  match: ScheduleMatch;
  team: NonNullable<ReturnType<typeof matchTeam>>;
  teamId: string;
  matchId: string;
  snapshot: import("../types/apa.ts").LeagueSnapshot;
  liveMatch?: ScheduleMatch;
  liveTeam?: SnapshotTeam;
  historical?: HistoricalMatch;
  profile?: HistoricalTeamProfile;
  captainTools?: boolean;
}) {
  const home = match.home?.external_id === teamId;
  const { completed, upcoming, opponent, result, bye, rows, roster } = matchDetailModel({
    home,
    match,
    liveMatch,
    liveTeam,
    matchId,
    historical,
    snapshot,
    teamId,
    profile,
  });
  return (
    <div className="apa-match-detail">
      <Link to="/matches">‹ Back to matches</Link>
      <MatchDetailHeader
        match={match}
        completed={completed}
        upcoming={upcoming}
        team={team}
        opponent={opponent}
        result={result}
        home={home}
        bye={bye}
        captainTools={captainTools}
        teamId={teamId}
        matchId={matchId}
      />
      {!bye &&
        (completed || rows.length > 0 ? (
          <IndividualMatchResults rows={rows} teamName={team.name} opponentName={opponent?.name} />
        ) : (
          <OpponentRoster roster={roster} />
        ))}
    </div>
  );
}

function MatchDetailHeader({
  match,
  completed,
  upcoming,
  team,
  opponent,
  result,
  home,
  bye,
  captainTools,
  teamId,
  matchId,
}: {
  match: ScheduleMatch;
  completed: boolean;
  upcoming: boolean;
  team: import("../types/apa.ts").SnapshotTeam | { name: string; external_id: string; in_latest_sync: boolean };
  opponent: import("../types/apa.ts").Nullable<import("../types/apa.ts").ScheduleSide> | undefined;
  result: { points: number; against: number; outcome: "W" | "L" | "T" } | null | undefined;
  home: boolean;
  bye: boolean;
  captainTools: boolean | undefined;
  teamId: string;
  matchId: string;
}) {
  return (
    <section className="apa-card apa-home-hero apa-match-hero">
      <span className="apa-home-eyebrow">
        {match.week != null ? "Week " + match.week + " · " : ""}
        {matchStatus(completed, upcoming)}
      </span>
      <h1>
        {team.name} vs {opponent?.name || "Unknown opponent"}
      </h1>
      {result && (
        <div className="apa-match-detail-score">
          <div className="apa-match-score-labels">
            <span>{team.name}</span>
            <span>{opponent?.name || "Unknown opponent"}</span>
          </div>
          <strong>
            {result.points} – {result.against}
          </strong>
          <div className="apa-match-score-rail" aria-hidden="true">
            <span style={{ flex: result.points }} />
            <span style={{ flex: result.against }} />
          </div>
          <span className="apa-match-outcome" data-outcome={result.outcome}>
            {{ W: "Win", L: "Loss", T: "Tie" }[result.outcome]}
          </span>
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
  );
}

function IndividualMatchResults({
  rows,
  teamName,
  opponentName,
}: {
  teamName: string;
  opponentName?: string | null;
  rows: (Omit<import("../types/apa.ts").ScoreObservation, "external_id"> & { match_position: number })[];
}) {
  return (
    <section className="apa-card apa-match-results">
      <h2>Individual match results</h2>
      {rows.length ? (
        <>
          <div className="apa-match-result-summary">
            <span>{rows.filter((row) => row.won === true).length} wins</span>
            <span>{rows.filter((row) => row.won === false).length} losses</span>
            <span>{rows.length}/5 positions</span>
          </div>
          <div className="apa-individual-match-grid apa-match-column-labels">
            <span>{teamName}</span>
            <span>Score</span>
            <span>{opponentName || "Opponent"}</span>
          </div>
          <div className="apa-match-card-list">
            {rows.map((row) => (
              <IndividualMatchCard key={row.match_position} row={row} />
            ))}
          </div>
          <p className="apa-muted">
            {rows.length} of 5 individual positions available. Team totals may include bonus points.
          </p>
        </>
      ) : (
        <p>Individual scores are not available yet.</p>
      )}
    </section>
  );
}

function IndividualMatchCard({
  row,
}: {
  row: Omit<import("../types/apa.ts").ScoreObservation, "external_id"> & { match_position: number };
}) {
  const outcome = individualOutcome(row.won);
  return (
    <article className="apa-individual-match" aria-label={"Match " + row.match_position}>
      <div className="apa-individual-match-grid">
        <div className="apa-individual-player" data-result={outcome} aria-label={playerResultLabel(outcome)}>
          <Player name={row.player_name} alias={row.alias_external_id} skill={row.skill_level} />
        </div>
        <div className="apa-individual-score">
          <small>#{row.match_position} · Points</small>
          <strong>
            {row.points ?? "—"}–{row.opponent_points ?? "—"}
          </strong>
          <small>
            Racks {row.racks_won ?? "—"}–{row.opponent_racks_won ?? "—"}
          </small>
        </div>
        <div
          className="apa-individual-player"
          data-result={opponentOutcome(outcome)}
          aria-label={playerResultLabel(opponentOutcome(outcome))}
        >
          <Player name={row.opponent_name} alias={row.opponent_alias_external_id} skill={row.opponent_skill_level} />
        </div>
      </div>
    </article>
  );
}

function opponentOutcome(outcome: string) {
  return outcome === "W" ? "L" : outcome === "L" ? "W" : "";
}

function playerResultLabel(outcome: string) {
  return outcome === "W" ? "Winner" : outcome === "L" ? "Loser" : "Result unavailable";
}

function individualOutcome(won: boolean | null | undefined) {
  if (won === true) {
    return "W";
  }
  return won === false ? "L" : "";
}

function matchStatus(completed: boolean, upcoming: boolean) {
  if (completed) {
    return "Completed match";
  }
  return upcoming ? "Upcoming match" : "Match details";
}

function matchTeam(
  liveMatch: ScheduleMatch | undefined,
  liveTeam: SnapshotTeam | undefined,
  profile: HistoricalTeamProfile | null | undefined,
  teamId: string | undefined,
) {
  if (liveMatch) {
    return liveTeam;
  }
  return profile ? { name: profile.name, external_id: teamId ?? profile.external_id, in_latest_sync: false } : null;
}

function historicalSchedule(
  historical: HistoricalMatch | undefined,
  team: { name: string; external_id: string } | null | undefined,
): ScheduleMatch | null {
  if (!historical) {
    return null;
  }
  const own = team ? { name: team.name, external_id: team.external_id } : null;
  const rival = { name: historical.opponent_name, external_id: historical.opponent_external_id };
  const known = isInteger(historical.points) && isInteger(historical.opponent_points);
  return {
    ...historical,
    home: historical.home ? own : rival,
    away: historical.home ? rival : own,
    status: known ? "COMPLETED" : null,
    scored: known,
    scores: {
      home: historical.home ? historical.points : historical.opponent_points,
      away: historical.home ? historical.opponent_points : historical.points,
    },
  };
}

function historicalResult(historical: HistoricalMatch | undefined) {
  if (!isInteger(historical?.points) || !isInteger(historical?.opponent_points)) {
    return null;
  }
  return {
    points: historical.points,
    against: historical.opponent_points,
    outcome: matchOutcome(historical.points, historical.opponent_points),
  };
}

function matchDetailModel({
  home,
  match,
  liveMatch,
  liveTeam,
  matchId,
  historical,
  snapshot,
  teamId,
  profile,
}: {
  home: boolean;
  match: ScheduleMatch;
  liveMatch: ScheduleMatch | undefined;
  liveTeam: SnapshotTeam | undefined;
  matchId: string;
  historical: HistoricalMatch | undefined;
  snapshot: import("../types/apa.ts").LeagueSnapshot;
  teamId: string;
  profile: HistoricalTeamProfile | undefined;
}) {
  const opponent = home ? match.away : match.home;
  const bye = opponent?.name?.trim().toLowerCase() === "bye";
  const result =
    liveMatch && liveTeam
      ? dashboardResults(liveTeam).find((row) => row.external_id === matchId)
      : historicalResult(historical);
  const completed = match.status === "COMPLETED" || match.scored === true;
  const upcoming = timestamp(match.starts_at) >= Date.now() && !completed;
  const rows = liveMatch
    ? matchScoreRows(snapshot.history_evidence, teamId, matchId)
    : [...(profile?.individual_results?.[matchId] || [])].sort((a, b) => a.match_position - b.match_position);
  const roster = opponentRoster(liveMatch, liveTeam, opponent);
  return { completed, upcoming, opponent, result, bye, rows, roster };
}

function OpponentRoster({ roster }: { roster: import("../types/apa.ts").RosterPlayer[] }) {
  return (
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
  );
}

function opponentRoster(
  liveMatch: ScheduleMatch | undefined,
  liveTeam: SnapshotTeam | undefined,
  opponent: ScheduleMatch["home"],
) {
  const roster = liveMatch && opponent ? liveTeam?.opponent_rosters?.[opponent.external_id]?.players || [] : [];
  return roster;
}

function findLiveMatch(snapshot: import("../types/apa.ts").LeagueSnapshot | null, teamId?: string, matchId?: string) {
  const liveTeam = snapshot?.teams?.find((row) => row.external_id === teamId);
  const liveMatch = liveTeam?.schedule?.matches?.find((row) => row.external_id === matchId);
  return { liveTeam, liveMatch };
}
