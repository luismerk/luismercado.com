import type { LeagueSnapshot } from "../types/apa.ts";
import { isInteger } from "../types/apa.ts";
import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import TeamSelect from "./TeamSelect";
import { dashboardResults, dashboardContributions } from "./homeDashboard";
import { useSnapshotTeam } from "./useSnapshotTeam";

async function snapshotRequest(options: RequestInit = {}): Promise<LeagueSnapshot> {
  const response = await fetch("/api/league-snapshot", {
    credentials: "same-origin",
    cache: "no-store",
    ...options,
    headers: { Accept: "application/json", ...options.headers },
  });
  if (response.status === 401) {
    throw new Error("Your dashboard session expired. Sign in again.");
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(result.error || "Unable to load APA data. Try again.");
  }
  return result;
}

export default function TeamScreen() {
  const [snapshot, setSnapshot] = useState<LeagueSnapshot | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const abort = new AbortController();
    snapshotRequest({ signal: abort.signal })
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
  const teams = snapshot?.teams || [];
  const [selected, setSelectedId] = useSnapshotTeam(teams);
  const { roster, results, contributions, points, wins, losses, levels, counts } = selectedTeamModel(
    selected,
    snapshot,
  );
  return (
    <>
      <header className="apa-team-title">
        <h1>{selected?.name || "Teams"}</h1>
        <p className="apa-muted">Team overview and roster contributions</p>
      </header>
      <section className="apa-card apa-team-overview">
        <h2>Team overview</h2>
        {!snapshot && !error && <p role="status">Loading teams…</p>}
        {error && (
          <p role="alert" className="apa-error">
            {error}
          </p>
        )}
        {snapshot && !selected && <p>No teams available yet.</p>}
        {selected && (
          <>
            <TeamSelect id="synced-team" teams={teams} selectedId={selected.external_id} onChange={setSelectedId} />
            <TeamOverviewMetrics
              results={results}
              points={points}
              wins={wins}
              losses={losses}
              roster={roster}
              levels={levels}
            />
            <TeamRoster roster={roster} counts={counts} contributions={contributions} />
          </>
        )}
      </section>
    </>
  );
}

function TeamRoster({
  roster,
  counts,
  contributions,
}: {
  roster: import("../types/apa.ts").RosterPlayer[];
  counts: Map<
    import("../types/apa.ts").Nullable<string> | undefined,
    import("../types/apa.ts").RosterPlayer & import("../types/apa.ts").PlayerMatchCounts
  >;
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
    <div className="apa-team-roster">
      <h3>Roster</h3>
      <div className="apa-team-player-grid">
        {roster.map((player, index) => {
          const stats = counts.get(player.external_id);
          const contribution = contributions[index];
          const played = stats?.matches_played;
          const won = stats?.matches_won;
          const known = isInteger(played) && isInteger(won) && played >= won && won >= 0;
          return (
            <article className="apa-team-player-card" key={player.external_id || index}>
              <span
                className="apa-team-skill"
                data-level={player.skill_level ?? "unknown"}
                aria-label={player.skill_level == null ? "Unknown skill level" : "Skill level " + player.skill_level}
              >
                {player.skill_level ?? "—"}
              </span>
              <div>
                <strong>
                  {player.alias_external_id ? (
                    <Link to={"/players/" + encodeURIComponent(player.alias_external_id)}>{player.name}</Link>
                  ) : (
                    player.name
                  )}
                </strong>
                <small>{known ? won + " wins / " + played + " played" : "Statistics unavailable"}</small>
              </div>
              {known && played > 0 && <span className="apa-team-win-rate">{Math.round((100 * won) / played)}%</span>}
              <PlayerContributionStats contribution={contribution} />
            </article>
          );
        })}
      </div>
      <p className="apa-muted">
        Roster win counts are saved APA statistics. Imported records and points use individual results for this team
        only and may be incomplete. Recent form is newest first.
      </p>
      {!roster.length && <p className="apa-muted">No roster players available.</p>}
    </div>
  );
}

function TeamOverviewMetrics({
  results,
  points,
  wins,
  losses,
  roster,
  levels,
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
  points: number;
  wins: number;
  losses: number;
  roster: import("../types/apa.ts").RosterPlayer[];
  levels: number[];
}) {
  return (
    <>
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
      <p className="apa-muted">
        Confirmed scores for this team session. <Link to="/matches">Match results</Link> ·{" "}
        <Link to="/stats">Performance analysis</Link>
      </p>
      <div className="apa-team-summary">
        <div>
          <small>Players</small>
          <strong>{roster.length}</strong>
        </div>
        <div>
          <small>Average SL</small>
          <strong>{levels.length ? (levels.reduce((a, b) => a + b, 0) / levels.length).toFixed(1) : "—"}</strong>
        </div>
        <div>
          <small>Skill range</small>
          <strong>{levels.length ? Math.min(...levels) + "–" + Math.max(...levels) : "—"}</strong>
        </div>
      </div>
    </>
  );
}

function PlayerContributionStats({
  contribution,
}: {
  contribution: {
    played: number;
    wins: number;
    points: number;
    form: ("W" | "L")[];
    external_id?: import("../types/apa.ts").Nullable<import("../types/apa.ts").ExternalId>;
    alias_external_id?: import("../types/apa.ts").Nullable<import("../types/apa.ts").ExternalId>;
    name: string;
    skill_level?: import("../types/apa.ts").Nullable<number>;
    provisional_skill?: boolean;
  };
}) {
  return (
    <div className="apa-team-contribution">
      <span>
        <small>Imported record</small>
        <strong>
          {contribution.played ? contribution.wins + "–" + (contribution.played - contribution.wins) : "—"}
        </strong>
      </span>
      <span>
        <small>Points / match</small>
        <strong>{contribution.played ? (contribution.points / contribution.played).toFixed(1) : "—"}</strong>
      </span>
      <span>
        <small>Recent form</small>
        <span className="apa-dashboard-form">
          {contribution.form.length
            ? contribution.form.map((outcome, i) => (
                <span key={i} data-outcome={outcome}>
                  {outcome}
                </span>
              ))
            : "—"}
        </span>
      </span>
    </div>
  );
}

function selectedTeamModel(
  selected: import("../types/apa.ts").SnapshotTeam | undefined,
  snapshot: LeagueSnapshot | null,
) {
  const roster = selected?.players || [];
  const results = selected ? dashboardResults(selected) : [];
  const contributions = selected ? dashboardContributions(selected, snapshot?.history_evidence) : [];
  const points = results.reduce((sum, row) => sum + row.points, 0);
  const wins = results.filter((row) => row.outcome === "W").length;
  const losses = results.filter((row) => row.outcome === "L").length;
  const levels = roster
    .map((player) => player.skill_level)
    .filter((level): level is number => isInteger(level) && level >= 2 && level <= 7);
  const counts = new Map(
    (selected?.player_statistics?.players || [])
      .filter((player) => player.external_id)
      .map((player) => [player.external_id, player]),
  );

  return { roster, results, contributions, points, wins, losses, levels, counts };
}
