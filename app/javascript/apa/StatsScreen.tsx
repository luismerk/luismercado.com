import type { LeagueSnapshot, RosterPlayer, PlayerMatchCounts } from "../types/apa.ts";
import type { PlayerSortField } from "./playerStatistics.ts";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import HistoricalMatches from "./HistoricalMatches";
import TeamSelect from "./TeamSelect";
import { playerMatchMetrics } from "./playerStatistics";
import { dashboardResults, dashboardContributions } from "./homeDashboard";
import { summarizeResults, skillBreakdown } from "./teamAnalytics";
import { useSnapshotTeam } from "./useSnapshotTeam";
import {
  SessionScoreChart,
  ScoreResultsTable,
  OpponentStatsTable,
  OfficialPlayerPerformance,
} from "./TeamStatisticsSections";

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
  const players = currentRosterStatistics(selected);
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
    <TeamSessionStatistics
      snapshot={snapshot}
      error={error}
      selected={selected}
      teams={teams}
      setSelectedId={setSelectedId}
      totals={totals}
      alias={alias}
      setAlias={setAlias}
      identityKey={identityKey}
      identityOptions={identityOptions}
      results={results}
      playedMatches={playedMatches}
      maxScore={maxScore}
      contributions={contributions}
      skills={skills}
      observation={observation}
      known={known}
      played={played}
      won={won}
      players={players}
      sort={sort}
      setSort={setSort}
    />
  );
}

type TeamSessionStatisticsProps = {
  snapshot: LeagueSnapshot | null;
  error: string;
  selected: import("../types/apa.ts").SnapshotTeam | undefined;
  teams: import("../types/apa.ts").SnapshotTeam[];
  setSelectedId: (next: string) => void;
  totals: ReturnType<typeof summarizeResults>;
  alias: string;
  setAlias: import("react").Dispatch<import("react").SetStateAction<string>>;
  identityKey: string;
  identityOptions: RosterPlayer[];
  results: ReturnType<typeof dashboardResults>;
  playedMatches: Set<string>;
  maxScore: number;
  contributions: ReturnType<typeof dashboardContributions>;
  skills: { level: number; played: number; wins: number; points: number }[];
  observation:
    | import("../types/apa.ts").Nullable<{ players: (RosterPlayer & PlayerMatchCounts)[]; synced_at?: string }>
    | undefined;
  known: { played: number; won: number; lost: number; winRate: number | null }[];
  played: number;
  won: number;
  players: (RosterPlayer & PlayerMatchCounts)[];
  sort: PlayerSortField;
  setSort: import("react").Dispatch<import("react").SetStateAction<PlayerSortField>>;
};

function TeamSessionStatistics({
  snapshot,
  error,
  selected,
  teams,
  setSelectedId,
  totals,
  alias,
  setAlias,
  identityKey,
  identityOptions,
  results,
  playedMatches,
  maxScore,
  contributions,
  skills,
  observation,
  known,
  played,
  won,
  players,
  sort,
  setSort,
}: TeamSessionStatisticsProps) {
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
        <SessionPerformance
          teams={teams}
          selected={selected}
          setSelectedId={setSelectedId}
          totals={totals}
          alias={alias}
          setAlias={setAlias}
          identityKey={identityKey}
          identityOptions={identityOptions}
          results={results}
          playedMatches={playedMatches}
          maxScore={maxScore}
          contributions={contributions}
          skills={skills}
          observation={observation}
          known={known}
          played={played}
          won={won}
          players={players}
          sort={sort}
          setSort={setSort}
        />
      )}
      <HistoricalMatches analytics />
      <p>
        <Link to="/history">View archived team results</Link>
      </p>
    </>
  );
}

function SessionPerformance({
  teams,
  selected,
  setSelectedId,
  totals,
  alias,
  setAlias,
  identityKey,
  identityOptions,
  results,
  playedMatches,
  maxScore,
  contributions,
  skills,
  observation,
  known,
  played,
  won,
  players,
  sort,
  setSort,
}: Omit<TeamSessionStatisticsProps, "snapshot" | "error" | "selected"> & {
  selected: NonNullable<TeamSessionStatisticsProps["selected"]>;
}) {
  return (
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
      <SessionScoring
        alias={alias}
        setAlias={setAlias}
        identityKey={identityKey}
        identityOptions={identityOptions}
        results={results}
        selected={selected}
        playedMatches={playedMatches}
        maxScore={maxScore}
      />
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
  );
}

function SessionScoring({
  alias,
  setAlias,
  identityKey,
  identityOptions,
  results,
  selected,
  playedMatches,
  maxScore,
}: Pick<
  TeamSessionStatisticsProps,
  "alias" | "setAlias" | "identityKey" | "identityOptions" | "results" | "playedMatches" | "maxScore"
> & { selected: NonNullable<TeamSessionStatisticsProps["selected"]> }) {
  return (
    <>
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
            Team score on the left, opponent on the right. Bar lengths share a common point scale; scores include any
            bonus points.
          </p>
          <SessionScoreChart results={results} selected={selected} playedMatches={playedMatches} maxScore={maxScore} />
        </>
      ) : (
        <p>No confirmed scores available.</p>
      )}
      <h3>Home and away</h3>
      <ScoreResultsTable results={results} selected={selected} />
    </>
  );
}

function currentRosterStatistics(
  selected: import("../types/apa.ts").SnapshotTeam | undefined,
): (RosterPlayer & PlayerMatchCounts)[] {
  const observed = selected?.player_statistics;
  if (!selected || !observed || (observed.synced_at && observed.synced_at === selected.last_seen_at)) {
    return observed?.players || selected?.players || [];
  }
  const counts = new Map(
    observed.players.filter((player) => player.external_id).map((player) => [player.external_id, player]),
  );
  return selected.players.map((player) => {
    const stats = player.external_id ? counts.get(player.external_id) : undefined;
    return { ...player, matches_played: stats?.matches_played, matches_won: stats?.matches_won };
  });
}
