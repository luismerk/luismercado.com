import type { RosterPlayer, PlayerMatchCounts } from "../types/apa.ts";
import type { PlayerSortField } from "./playerStatistics.ts";
import { Link } from "react-router-dom";
import { playerMatchMetrics, sortPlayers } from "./playerStatistics";
import { summarizeResults } from "./teamAnalytics";

export function SessionScoreChart({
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

export function ScoreResultsTable({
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

export function OpponentStatsTable({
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

export function OfficialPlayerPerformance({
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
            <>
              <p className="apa-muted">Statistics may not reflect recent roster changes.</p>
              <p className="apa-muted">Skill levels are from the latest roster.</p>
            </>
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
      <OfficialPlayerTable players={players} sort={sort} />
      <p className="apa-muted">— means unavailable. For historical results, explore player profiles.</p>
    </details>
  );
}

const display = (value: number | null | undefined) => value ?? "—";

function OfficialPlayerTable({
  players,
  sort,
}: {
  players: (RosterPlayer & PlayerMatchCounts)[];
  sort: PlayerSortField;
}) {
  return (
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
  );
}
