import { matchOutcome } from "./homeDashboard";
import type { HistoricalMatch, HistoricalTeamProfile } from "../types/apaAnalytics.ts";
import { isInteger } from "../types/apa.ts";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

const teamLink = (id: string) => "/history/teams/" + encodeURIComponent(id);
const scored = (row: HistoricalMatch): row is HistoricalMatch & { points: number; opponent_points: number } =>
  isInteger(row.points) && isInteger(row.opponent_points) && row.points >= 0 && row.opponent_points >= 0;
function resultLabel(row: HistoricalMatch & { points: number; opponent_points: number }) {
  return { W: "Win", L: "Loss", T: "Tie" }[matchOutcome(row.points, row.opponent_points)];
}
function summary(rows: HistoricalMatch[]) {
  const known = rows.filter(scored);
  return {
    played: known.length,
    wins: known.filter((row) => row.points > row.opponent_points).length,
    losses: known.filter((row) => row.points < row.opponent_points).length,
    ties: known.filter((row) => row.points === row.opponent_points).length,
    points: known.reduce((sum, row) => sum + row.points, 0),
    against: known.reduce((sum, row) => sum + row.opponent_points, 0),
  };
}
export default function HistoryTeamProfileScreen() {
  const { teamId } = useParams();
  const [profile, setProfile] = useState<HistoricalTeamProfile | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const abort = new AbortController();
    setProfile(null);
    setError("");
    fetch("/api/history-teams/" + encodeURIComponent(teamId ?? ""), {
      signal: abort.signal,
      headers: { Accept: "application/json" },
    })
      .then(async (response) => {
        const data: HistoricalTeamProfile = await response.json();
        if (!response.ok) {
          throw new Error(data.error || "Unable to load team.");
        }
        return data;
      })
      .then((data) => {
        if (!abort.signal.aborted) {
          setProfile(data);
        }
      })
      .catch((err) => {
        if (!abort.signal.aborted) {
          setError(err.message);
        }
      });
    return () => abort.abort();
  }, [teamId]);
  if (error) {
    return (
      <>
        <Link to="/history">Back to history</Link>
        <p role="alert">{error}</p>
      </>
    );
  }
  if (!profile) {
    return <p role="status">Loading team profile…</p>;
  }
  const stats = summary(profile.matches);
  const results = profile.matches.filter(scored);
  const maxScore = Math.max(1, ...results.flatMap((row) => [row.points, row.opponent_points]));
  const opponents = new Map<string, HistoricalMatch[]>();
  profile.matches.filter(scored).forEach((row) => {
    const rows = opponents.get(row.opponent_external_id) ?? [];
    rows.push(row);
    opponents.set(row.opponent_external_id, rows);
  });
  return (
    <>
      <Link to="/history">Back to history</Link>
      <h1>{profile.name}</h1>
      <p className="apa-muted">
        {profile.session_name}
        {profile.session_year && !String(profile.session_name).includes(String(profile.session_year))
          ? " · " + profile.session_year
          : ""}{" "}
        · APA team {profile.external_id}
      </p>
      <HistoricalSessionPerformance
        stats={stats}
        profile={profile}
        results={results}
        teamId={teamId}
        maxScore={maxScore}
      />
      <HistoricalRoster profile={profile} />
      <HistoricalPlayerArchive opponents={opponents} />
      <HistoricalTeamMatches profile={profile} teamId={teamId} />
    </>
  );
}

function HistoricalScoreChart({
  results,
  teamId,
  maxScore,
}: {
  results: (HistoricalMatch & { points: number; opponent_points: number })[];
  teamId: string | undefined;
  maxScore: number;
}) {
  return (
    <div className="apa-score-chart">
      <div className="apa-score-chart-head">
        <span>Opponent</span>
        <span>Team</span>
        <span>Opponent</span>
        <span>Result</span>
      </div>
      {results.map((row) => {
        const outcome = matchOutcome(row.points, row.opponent_points);
        return (
          <div className="apa-score-chart-row" key={row.external_id} data-outcome={outcome}>
            <Link
              className="apa-score-chart-label"
              to={"/matches/" + encodeURIComponent(teamId ?? "") + "/" + encodeURIComponent(row.external_id)}
            >
              <small>
                {row.week != null ? "W" + row.week : ""}
                <span>
                  {row.starts_at
                    ? new Date(row.starts_at).toLocaleDateString(undefined, { month: "short", day: "numeric" })
                    : "—"}
                </span>
              </small>
              <span>{row.opponent_name}</span>
            </Link>
            <div className="apa-score-half apa-score-own">
              <strong>{row.points}</strong>
              <span className="apa-score-fill" style={{ width: (100 * row.points) / maxScore + "%" }} />
            </div>
            <div className="apa-score-half apa-score-other">
              <span className="apa-score-fill" style={{ width: (100 * row.opponent_points) / maxScore + "%" }} />
              <strong>{row.opponent_points}</strong>
            </div>
            <span className="apa-score-outcome" aria-label={{ W: "Win", L: "Loss", T: "Tie" }[outcome]}>
              {outcome}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function HistoricalOpponents({
  results,
}: {
  results: (HistoricalMatch & { points: number; opponent_points: number })[];
}) {
  return (
    <div className="apa-stat-table-wrap">
      <table className="apa-stat-table">
        <thead>
          <tr>
            {["Venue", "Played", "W–L–T", "Points / match"].map((label) => (
              <th key={label} scope="col">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[true, false].map((home) => {
            const t = summary(results.filter((row) => row.home === home));
            return (
              <tr key={String(home)}>
                <th scope="row">{home ? "Home" : "Away"}</th>
                <td>{t.played}</td>
                <td>
                  {t.wins}–{t.losses}–{t.ties}
                </td>
                <td>{t.played ? (t.points / t.played).toFixed(1) : "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function HistoricalRoster({ profile }: { profile: HistoricalTeamProfile }) {
  return (
    <section className="apa-card">
      <h2>Historical roster and contributions</h2>
      <p className="apa-muted">
        Imported individual results for this team only, including former members. Individual points exclude team
        bonuses.
      </p>
      <div className="apa-stat-table-wrap" tabIndex={0} role="region" aria-label="Historical results table">
        <table className="apa-scout-table">
          <thead>
            <tr>
              {["Player", "Played", "Won", "Win %", "Points", "PPM"].map((label) => (
                <th key={label}>{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[...profile.players]
              .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name))
              .map((player) => (
                <tr key={player.alias_external_id}>
                  <th scope="row">
                    <Link to={"/players/" + encodeURIComponent(player.alias_external_id)}>{player.name}</Link>
                  </th>
                  <td>{player.played}</td>
                  <td>{player.played ? player.wins : "—"}</td>
                  <td>{player.played ? Math.round((100 * player.wins) / player.played) + "%" : "—"}</td>
                  <td>{player.played ? player.points : "—"}</td>
                  <td>{player.played ? (player.points / player.played).toFixed(2) : "—"}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      {!profile.players.length && <p>No imported roster.</p>}
    </section>
  );
}

function HistoricalPlayerArchive({ opponents }: { opponents: Map<string, HistoricalMatch[]> }) {
  return (
    <details className="apa-card apa-history-archive">
      <summary>Head-to-head team records</summary>
      <div className="apa-stat-table-wrap" tabIndex={0} role="region" aria-label="Historical results table">
        <table className="apa-scout-table">
          <thead>
            <tr>
              {["Opponent", "Played", "W", "L", "T", "Points"].map((label) => (
                <th key={label}>{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[...opponents.entries()].map(([id, rows]) => {
              const record = summary(rows);
              return (
                <tr key={id}>
                  <th scope="row">
                    <Link to={teamLink(id)}>{rows[0].opponent_name}</Link>
                  </th>
                  <td>{record.played}</td>
                  <td>{record.wins}</td>
                  <td>{record.losses}</td>
                  <td>{record.ties}</td>
                  <td>{record.points}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {!opponents.size && <p>No recorded team scores.</p>}
    </details>
  );
}

function HistoricalTeamMatches({ profile, teamId }: { profile: HistoricalTeamProfile; teamId: string | undefined }) {
  return (
    <section className="apa-card">
      <h2>Match history</h2>
      <div className="apa-stat-table-wrap" tabIndex={0} role="region" aria-label="Historical results table">
        <table className="apa-scout-table">
          <thead>
            <tr>
              {["Week", "Date", "Opponent", "Score", "Result", "Scoresheet"].map((label) => (
                <th key={label}>{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {profile.matches.map((row) => (
              <tr key={row.external_id}>
                <td>{row.week ?? "—"}</td>
                <td>{row.starts_at ? new Date(row.starts_at).toLocaleDateString() : "—"}</td>
                <td>
                  <Link to={teamLink(row.opponent_external_id)}>{row.opponent_name}</Link>
                </td>
                <td>
                  <Link to={"/matches/" + encodeURIComponent(teamId ?? "") + "/" + encodeURIComponent(row.external_id)}>
                    {scored(row) ? row.points + "–" + row.opponent_points : "View match"}
                  </Link>
                </td>
                <td>
                  <span
                    className="apa-history-result"
                    data-result={scored(row) ? resultLabel(row).toLowerCase() : "unknown"}
                  >
                    {scored(row) ? resultLabel(row) : "Unknown"}
                  </span>
                </td>
                <td>
                  <a
                    href={"https://league.poolplayers.com/Philadelphia/match/" + encodeURIComponent(row.external_id)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {row.individual_scores_imported ? "Imported" : "APA source"}
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function HistoricalSessionPerformance({
  stats,
  profile,
  results,
  teamId,
  maxScore,
}: {
  stats: { played: number; wins: number; losses: number; ties: number; points: number; against: number };
  profile: HistoricalTeamProfile;
  results: (HistoricalMatch & { points: number; opponent_points: number })[];
  teamId: string | undefined;
  maxScore: number;
}) {
  return (
    <section className="apa-card">
      <h2>Session performance</h2>
      <p className="apa-muted">
        Recorded team scores include official bonus points. Unscored fixtures are excluded from performance metrics.
      </p>
      <div className="apa-dashboard-metrics">
        {[
          ["Points scored", stats.played ? stats.points : "—"],
          ["Points conceded", stats.played ? stats.against : "—"],
          ["Points / match", stats.played ? (stats.points / stats.played).toFixed(1) : "—"],
          ["Win rate", stats.played ? ((100 * stats.wins) / stats.played).toFixed(1) + "%" : "—"],
          ["Record (W–L–T)", stats.wins + "–" + stats.losses + "–" + stats.ties],
          ["Matches scored", stats.played + " / " + profile.matches.length],
        ].map(([label, value]) => (
          <div key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      <h3>Scoring by match</h3>
      {results.length ? (
        <>
          <p className="apa-muted">
            Team score on the left, opponent on the right. Both bars use the same point scale.
          </p>
          <HistoricalScoreChart results={results} teamId={teamId} maxScore={maxScore} />
        </>
      ) : (
        <p>No recorded scores available.</p>
      )}
      <h3>Home and away</h3>
      <HistoricalOpponents results={results} />
      <details className="apa-analytics-official">
        <summary>Result coverage</summary>
        <p>
          {profile.matches.filter((row) => row.individual_scores_imported).length} fixtures with imported individual
          results · {profile.schedule_imported ? "Schedule imported" : "Partial schedule"}. Results may be incomplete.
        </p>
      </details>
    </section>
  );
}
