import type { LeagueSnapshot, RosterPlayer, PlayerMatchCounts } from "../types/apa.ts";
import type { PlayerSortField } from "./playerStatistics.ts";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import HistoricalMatches from "./HistoricalMatches";
import TeamSelect from "./TeamSelect";
import { playerMatchMetrics, sortPlayers } from "./playerStatistics";
import { dashboardResults, dashboardContributions } from "./homeDashboard";
import { summarizeResults, skillBreakdown } from "./teamAnalytics";

import { useSnapshotTeam } from "./useSnapshotTeam";

const display = (value: number | null | undefined) => value ?? "—";

export default function StatsScreen({ email }: { email?: string }) {
  const [snapshot, setSnapshot] = useState<LeagueSnapshot | null>(null);
  const identityKey = "apa.stats.player." + email;
  const [alias, setAlias] = useState(() => localStorage.getItem(identityKey) || "");
  const [sort, setSort] = useState<PlayerSortField>("name");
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
        if (response.status === 401) {
          throw new Error("Your dashboard session expired. Sign in again.");
        }
        if (!response.ok) {
          throw new Error("Unable to load player statistics.");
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

  const teams = snapshot?.teams || [];
  const [selected, setSelectedId] = useSnapshotTeam(teams);
  const observation = selected?.player_statistics;
  const players: (RosterPlayer & PlayerMatchCounts)[] = observation?.players || selected?.players || [];
  const known = players.map(playerMatchMetrics).filter((metrics) => metrics.played !== null);
  const played = known.reduce((sum, metrics) => sum + metrics.played, 0);
  const won = known.reduce((sum, metrics) => sum + metrics.won, 0);

  const results = selected ? dashboardResults(selected) : [];
  const totals = summarizeResults(results);
  const contributions = selected ? dashboardContributions(selected, snapshot?.history_evidence) : [];
  const skills = selected ? skillBreakdown(snapshot?.history_evidence, selected.external_id) : [];
  const identityOptions = [
    ...new Map(
      teams
        .flatMap((t) => t.players || [])
        .filter((p) => p.alias_external_id)
        .map((p) => [String(p.alias_external_id), p]),
    ).values(),
  ].sort((a, b) => a.name.localeCompare(b.name));
  const playedMatches = new Set(
    Object.values(snapshot?.history_evidence || {})
      .flatMap((g) => g.scores || [])
      .filter(
        (r) =>
          alias &&
          String(r.alias_external_id) === alias &&
          r.team_external_id === selected?.external_id &&
          typeof r.won === "boolean",
      )
      .map((r) => String(r.match_external_id)),
  );
  const maxScore = Math.max(1, ...results.flatMap((r) => [r.points, r.against]));
  return (
    <>
      <h1>Team statistics</h1>
      <p className="apa-muted">Scoring trends, match performance and player contributions.</p>
      {!snapshot && !error && <p role="status">Loading teams…</p>}
      {error && (
        <p className="apa-error" role="alert">
          {error}
        </p>
      )}
      {snapshot && !selected && (
        <section className="apa-card">
          <p>No teams available yet.</p>
          <Link to="/team">View teams</Link>
        </section>
      )}
      {selected && (
        <section className="apa-card apa-player-stats">
          <TeamSelect id="stats-team" teams={teams} selectedId={selected.external_id} onChange={setSelectedId} />
          {!selected.in_latest_sync && (
            <p className="apa-muted">
              Archived team · Last updated {new Date(selected.last_seen_at ?? "").toLocaleString()}.
            </p>
          )}
          <h2>Session performance</h2>
          <div className="apa-dashboard-metrics">
            {[
              ["Points scored", totals.played ? totals.points : "—"],
              ["Points conceded", totals.played ? totals.against : "—"],
              ["Average points", totals.average?.toFixed(1) ?? "—"],
              ["Win rate", totals.played ? ((100 * totals.wins) / totals.played).toFixed(1) + "%" : "—"],
            ].map(([label, value]) => (
              <div key={label}>
                <span>{label}</span>
                <strong>{value}</strong>
              </div>
            ))}
          </div>
          <h3>Scoring by match</h3>
          <label className="apa-score-identity">
            Your APA player
            <select
              value={alias}
              onChange={(e) => {
                setAlias(e.target.value);
                localStorage.setItem(identityKey, e.target.value);
              }}
            >
              <option value="">Select yourself</option>
              {identityOptions.map((p) => (
                <option key={p.alias_external_id} value={p.alias_external_id ?? undefined}>
                  {p.name} · #{p.alias_external_id}
                </option>
              ))}
            </select>
          </label>
          <p className="apa-muted">
            Your selection is remembered in this browser. Played marks confirmed individual results only; missing
            scoresheets may hide appearances.
          </p>
          {results.length ? (
            <>
              <p className="apa-muted">
                Team score on the left, opponent on the right. Bar lengths share a common point scale; scores include
                any bonus points.
              </p>
              <SessionScoreChart
                results={results}
                selected={selected}
                playedMatches={playedMatches}
                maxScore={maxScore}
              />
            </>
          ) : (
            <p>No confirmed scores available.</p>
          )}
          <h3>Home and away</h3>
          <ScoreResultsTable results={results} selected={selected} />
          <h2>Individual scoring contributions</h2>
          <p className="apa-muted">
            Imported individual results for this team session only. Missing scoresheets are not counted as losses.
          </p>
          <OpponentStatsTable contributions={contributions} />
          <h3>Performance by skill level at time of play</h3>
          {skills.length ? (
            <div className="apa-stat-table-wrap">
              <table className="apa-stat-table">
                <thead>
                  <tr>
                    {["SL", "Played", "Win %", "Points / match"].map((l) => (
                      <th key={l}>{l}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {skills.map((r) => (
                    <tr key={r.level}>
                      <th scope="row">{r.level}</th>
                      <td>{r.played}</td>
                      <td>{((100 * r.wins) / r.played).toFixed(1)}%</td>
                      <td>{(r.points / r.played).toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p>No imported individual results available.</p>
          )}
          <OfficialPlayerPerformance
            observation={observation}
            selected={selected}
            known={known}
            played={played}
            won={won}
            players={players}
            sort={sort}
            setSort={setSort}
          />
        </section>
      )}
      <HistoricalMatches analytics />
      <p>
        <Link to="/history">View archived team results</Link>
      </p>
    </>
  );
}

function SessionScoreChart({
  results,
  selected,
  playedMatches,
  maxScore,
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
  selected: import("../types/apa.ts").SnapshotTeam;
  playedMatches: Set<string>;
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
      {[...results].reverse().map((r) => (
        <div className="apa-score-chart-row" key={r.external_id} data-outcome={r.outcome}>
          <Link
            className="apa-score-chart-label"
            to={"/matches/" + encodeURIComponent(selected.external_id) + "/" + encodeURIComponent(r.external_id)}
          >
            <small>
              {r.week != null ? "W" + r.week : ""}
              <span>
                {r.starts_at
                  ? new Date(r.starts_at).toLocaleDateString(undefined, { month: "short", day: "numeric" })
                  : "—"}
              </span>
            </small>
            <span>
              {r.opponent}
              {playedMatches.has(String(r.external_id)) && <span className="apa-score-played">✓ Played</span>}
            </span>
          </Link>
          <div className="apa-score-half apa-score-own">
            <strong>{r.points}</strong>
            <span className="apa-score-fill" style={{ width: (100 * r.points) / maxScore + "%" }} />
          </div>
          <div className="apa-score-half apa-score-other">
            <span className="apa-score-fill" style={{ width: (100 * r.against) / maxScore + "%" }} />
            <strong>{r.against}</strong>
          </div>
          <span className="apa-score-outcome" aria-label={{ W: "Win", L: "Loss", T: "Tie" }[r.outcome]}>
            {r.outcome}
          </span>
        </div>
      ))}
    </div>
  );
}

function ScoreResultsTable({
  results,
  selected,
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
  selected: import("../types/apa.ts").SnapshotTeam;
}) {
  return (
    <div className="apa-stat-table-wrap">
      <table className="apa-stat-table">
        <thead>
          <tr>
            {["Venue", "Played", "W–L–T", "Points / match"].map((l) => (
              <th key={l}>{l}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[true, false].map((home) => {
            const t = summarizeResults(results.filter((r) => (r.home.external_id === selected.external_id) === home));
            return (
              <tr key={String(home)}>
                <th scope="row">{home ? "Home" : "Away"}</th>
                <td>{t.played}</td>
                <td>
                  {t.wins}–{t.losses}–{t.ties}
                </td>
                <td>{t.average?.toFixed(1) ?? "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function OpponentStatsTable({
  contributions,
}: {
  contributions: {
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
    <div className="apa-stat-table-wrap">
      <table className="apa-stat-table">
        <thead>
          <tr>
            {["Player", "Played", "Won", "Points", "Points / match"].map((l) => (
              <th key={l}>{l}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[...contributions]
            .sort((a, b) => b.points - a.points)
            .map((p, i) => (
              <tr key={p.external_id || i}>
                <th scope="row">
                  {p.alias_external_id ? (
                    <Link to={"/players/" + encodeURIComponent(p.alias_external_id)}>{p.name}</Link>
                  ) : (
                    p.name
                  )}
                </th>
                <td>{p.played || "—"}</td>
                <td>{p.played ? p.wins : "—"}</td>
                <td>{p.played ? p.points : "—"}</td>
                <td>{p.played ? (p.points / p.played).toFixed(2) : "—"}</td>
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}

function OfficialPlayerPerformance({
  observation,
  selected,
  known,
  played,
  won,
  players,
  sort,
  setSort,
}: {
  observation:
    | import("../types/apa.ts").Nullable<{ players: (RosterPlayer & PlayerMatchCounts)[]; synced_at?: string }>
    | undefined;
  selected: import("../types/apa.ts").SnapshotTeam;
  known: { played: number; won: number; lost: number; winRate: number | null }[];
  played: number;
  won: number;
  players: (RosterPlayer & PlayerMatchCounts)[];
  sort: PlayerSortField;
  setSort: import("react").Dispatch<import("react").SetStateAction<PlayerSortField>>;
}) {
  return (
    <details className="apa-analytics-official">
      <summary>Official APA roster statistics</summary>
      {observation ? (
        <>
          <p className="apa-muted">
            APA team-roster statistics · Synced {new Date(observation.synced_at ?? "").toLocaleString()}. Not lifetime
            totals.
          </p>
          {observation.synced_at !== selected.last_seen_at && (
            <p className="apa-muted">Statistics may not reflect recent roster changes.</p>
          )}
          <div className="apa-metrics apa-stats-summary">
            <section className="apa-card">
              <span className="apa-muted">Player matches</span>
              <strong>{known.length ? played : "—"}</strong>
            </section>
            <section className="apa-card">
              <span className="apa-muted">Player wins</span>
              <strong>{known.length ? won : "—"}</strong>
            </section>
            <section className="apa-card">
              <span className="apa-muted">Win rate</span>
              <strong>{played > 0 ? `${((100 * won) / played).toFixed(1)}%` : "—"}</strong>
            </section>
          </div>
          <p className="apa-muted">
            {known.length} of {players.length} players have known match counts. These are individual player matches, not
            team match results.
          </p>
        </>
      ) : (
        <p className="apa-muted">Match statistics are not available yet.</p>
      )}
      <div className="apa-roster-form apa-stats-sort">
        <h2>Player performance</h2>
        <label htmlFor="player-sort">Sort players</label>
        <select id="player-sort" value={sort} onChange={(event) => setSort(event.target.value as PlayerSortField)}>
          {[
            ["name", "Name (A–Z)"],
            ["skill_level", "Skill level"],
            ["played", "Matches played"],
            ["won", "Wins"],
            ["lost", "Losses"],
            ["winRate", "Win percentage"],
          ].map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <div className="apa-stat-table-wrap">
        <table className="apa-stat-table">
          <thead>
            <tr>
              <th scope="col">Player</th>
              <th scope="col">SL</th>
              <th scope="col">Played</th>
              <th scope="col">Won</th>
              <th scope="col">Lost</th>
              <th scope="col">Win %</th>
            </tr>
          </thead>
          <tbody>
            {sortPlayers(players, sort).map((player, index) => {
              const metrics = playerMatchMetrics(player);
              return (
                <tr key={index}>
                  <th scope="row">{player.name}</th>
                  <td>
                    <span className="apa-team-skill" data-level={player.skill_level ?? "unknown"}>
                      {display(player.skill_level)}
                    </span>
                  </td>
                  <td>{display(metrics.played)}</td>
                  <td className="apa-stat-wins">{display(metrics.won)}</td>
                  <td className="apa-stat-losses">{display(metrics.lost)}</td>
                  <td>
                    {metrics.winRate == null ? (
                      "—"
                    ) : (
                      <div className="apa-stat-rate">
                        <strong>{metrics.winRate.toFixed(1)}%</strong>
                        <span className="apa-stat-track" aria-hidden="true">
                          <span style={{ width: `${Math.max(0, Math.min(100, metrics.winRate))}%` }} />
                        </span>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="apa-muted">— means unavailable. For historical results, explore player profiles.</p>
    </details>
  );
}
