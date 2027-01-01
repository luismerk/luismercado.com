import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { LeagueSnapshot, SnapshotTeam, ScheduleMatch, PlayerId } from "../types/apa.ts";
import { timestamp } from "../types/apa.ts";
import { DEFAULT_LINEUP_STRATEGY, strategyLabels, lineupPlanningModel, readJson } from "./lineupPlanning";
import { planningPlayer } from "./lineupCombinations";
import { formatProjectedScore } from "./lineupProjection";
import { LineupScenario } from "./LineupScenario";
import { SessionMetrics, SessionForecastPanel, CumulativePoints } from "./SessionOutlookOverview";
import TeamSelect from "./TeamSelect";
import { useSnapshotTeam } from "./useSnapshotTeam";
import DivisionStandings from "./DivisionStandings";
import { actualLineupIds, recordAppearances } from "./sessionRotation";
import type { RotationContext } from "./sessionRotation";
import { SessionPlayingTime } from "./SessionPlayingTime";
import "./sessionOutlook.css";

type Projection = ReturnType<typeof lineupPlanningModel>;
export type Week = {
  match: ScheduleMatch;
  opponent: string;
  actual?: number;
  actualLineupIds?: PlayerId[];
  opponentActual?: number;
  projection?: Projection;
  planError?: boolean;
};

async function projectWeek(
  team: SnapshotTeam,
  match: ScheduleMatch,
  snapshot: LeagueSnapshot,
  strategy: string,
  allowConditional: boolean,
  signal: AbortSignal,
  rotationContext?: RotationContext,
): Promise<Week> {
  const home = match.home?.external_id === team.external_id;
  const opponent = (home ? match.away : match.home)?.name || "Opponent unavailable";
  const row: Week = { match, opponent };
  if (match.scored || match.status === "COMPLETED") {
    const score = home ? match.scores?.home : match.scores?.away;
    const opponentScore = home ? match.scores?.away : match.scores?.home;
    return {
      ...row,
      actual: score ?? undefined,
      opponentActual: opponentScore ?? undefined,
      actualLineupIds: actualLineupIds(team, match.external_id, snapshot.history_evidence),
    };
  }
  if (!team.in_latest_sync || !match.home || !match.away || team.players.length > 8) {
    return row;
  }
  const path = `/api/teams/${encodeURIComponent(team.external_id)}/matches/${encodeURIComponent(match.external_id)}/plan`;
  const plan = await readJson<{
    availability: Record<string, string>;
    required_player_ids: string[];
    lineup_player_ids: string[];
    error?: string;
  }>(path, signal).catch(() => null);
  if (!plan) {
    return { ...row, planError: true };
  }
  const players = team.players.map((player, id) => planningPlayer({ ...player, id: player.external_id || id }));
  return {
    ...row,
    projection: lineupPlanningModel({
      team,
      match,
      teams: snapshot.teams,
      normalizedHistory: snapshot.history_evidence,
      players,
      unavailable: Object.keys(plan.availability || {}).filter((id) => plan.availability[id] === "unavailable"),
      required: plan.required_player_ids || [],
      preferred: plan.lineup_player_ids || [],
      strategy,
      allowConditional,
      rotationContext,
    }),
  };
}

function SessionForecast({
  team,
  snapshot,
  strategy,
  allowConditional,
  balancedRotation,
}: {
  team: SnapshotTeam;
  snapshot: LeagueSnapshot;
  strategy: string;
  allowConditional: boolean;
  balancedRotation: boolean;
}) {
  const [weeks, setWeeks] = useState<Week[]>([]);
  const matches = team.schedule?.matches || [];
  useEffect(() => {
    const ordered = [...(team.schedule?.matches || [])].sort(
      (a, b) => (a.week ?? 0) - (b.week ?? 0) || timestamp(a.starts_at) - timestamp(b.starts_at),
    );
    const abort = new AbortController();
    let index = 0;
    const appearances = new Map<PlayerId, number>();
    let previousIds: readonly PlayerId[] = [];
    let timer: ReturnType<typeof setTimeout>;
    async function next() {
      if (index >= ordered.length) {
        return;
      }
      const row = await projectWeek(
        team,
        ordered[index++],
        snapshot,
        strategy,
        allowConditional,
        abort.signal,
        balancedRotation ? { appearances, previousIds } : undefined,
      );
      if (abort.signal.aborted) {
        return;
      }
      const ids = row.actualLineupIds ?? row.projection?.recommended?.player_ids ?? [];
      recordAppearances(appearances, ids);
      previousIds = ids.length === 5 ? ids : [];
      setWeeks((previous) => [...previous, row]);
      timer = setTimeout(next, 0);
    }
    timer = setTimeout(next, 0);
    return () => {
      abort.abort();
      clearTimeout(timer);
    };
  }, [team, snapshot, strategy, allowConditional, balancedRotation]);
  return (
    <>
      <SessionMetrics weeks={weeks} matchCount={matches.length} />
      {weeks.length < matches.length && (
        <p role="status" className="apa-muted">
          Calculating weekly projections… {weeks.length} / {matches.length}
        </p>
      )}
      <div className="apa-outlook-overview">
        <CumulativePoints weeks={weeks} matchCount={matches.length} />
        <SessionForecastPanel weeks={weeks} team={team} evidence={snapshot.division_evidence?.[team.external_id]} />
      </div>
      <section className="apa-outlook-weekly">
        <h2>Weekly lineup projections</h2>
        <p className="apa-muted">
          Unranked players are assumed SL3. The selected strategy ranks supported lineups. Scores assume those pairings
          occur; expand a week to see risk across all eligible opposing lineups. Saved availability and required players
          are respected. Historical lineup frequencies are smoothed when eligible earlier appearances exist; otherwise
          lineups are weighted equally. Pairing order remains uniform. Pairings are hypothetical; actual choices may
          differ.
        </p>
        {balancedRotation && (
          <p className="apa-muted">
            Balanced rotation avoids repeating the previous five when another eligible lineup exists, then favors
            players with fewer known or projected appearances. Equally balanced lineups use the selected strategy. Saved
            constraints still apply.
          </p>
        )}
        {strategy === "safe" && (
          <p className="apa-muted">
            Best worst-case margin prioritizes the lineup with the strongest downside protection; its best
            evidence-backed pairing is shown.
          </p>
        )}
        {!matches.length ? (
          <p>No synchronized schedule available.</p>
        ) : (
          <WeeklyTable weeks={weeks} team={team} strategy={strategy} allowConditional={allowConditional} />
        )}
      </section>
      <SessionPlayingTime weeks={weeks} team={team} matchCount={matches.length} />
      <DivisionStandings evidence={snapshot.division_evidence?.[team.external_id]} />
    </>
  );
}

function completed(row: Week) {
  return row.match.scored || row.match.status === "COMPLETED";
}

function WeeklyTable({
  weeks,
  team,
  strategy,
  allowConditional,
}: {
  weeks: Week[];
  team: SnapshotTeam;
  strategy: string;
  allowConditional: boolean;
}) {
  return (
    <div className="apa-outlook-table">
      <div className="apa-outlook-columns apa-outlook-table-head" aria-hidden="true">
        <span>Week</span>
        <span>Opponent</span>
        <span>Score (actual / projected)</span>
        <span>Win probability</span>
        <span>Lineup (SL total)</span>
        <span>Notes</span>
        <span />
      </div>
      {weeks.map((row) => (
        <WeekPreview
          key={row.match.external_id}
          row={row}
          team={team}
          strategy={strategy}
          allowConditional={allowConditional}
        />
      ))}
    </div>
  );
}

function WeekScore({ row }: { row: Week }) {
  const forecast = row.projection?.recommended?.projection.optimalPairing;
  if (completed(row)) {
    const known = row.actual !== undefined && row.opponentActual !== undefined;
    const tone = Math.sign((row.actual ?? 0) - (row.opponentActual ?? 0)) * Number(known);
    return (
      <span className="apa-outlook-score-cell">
        <strong className="apa-outlook-score" data-tone={tone}>
          {row.actual ?? "—"} – {row.opponentActual ?? "—"}
        </strong>
        <small>{known ? "Actual" : "Actual score incomplete"}</small>
      </span>
    );
  }
  if (!forecast) {
    return <span className="apa-muted">Projection unavailable</span>;
  }
  return (
    <span className="apa-outlook-score-cell">
      <strong className="apa-outlook-score" data-tone={Math.sign(forecast.score - forecast.opponentScore)}>
        {formatProjectedScore(forecast.mostLikelyScores)}
      </strong>
      <small>
        Most likely score · {(forecast.mostLikelyProbability * 100).toFixed(1)}% exact
        {forecast.mostLikelyScores.length > 1 ? " each" : ""}
      </small>
    </span>
  );
}

function weekNote(row: Week) {
  if (row.planError) {
    return "Plan unavailable";
  }
  if (completed(row)) {
    return "Completed";
  }
  if (row.projection?.recommended) {
    if (row.projection.rotationRepeated) return "Repeat unavoidable";
    if (row.projection.rotationApplied) return "Rotation pairing";
    return "Recommended pairing";
  }
  return "Not projected";
}

function WeekEvidence({
  ownCoverage,
  opponentCoverage,
  conditional,
}: {
  ownCoverage: number;
  opponentCoverage: number;
  conditional: boolean;
}) {
  return (
    <small className="apa-outlook-week-evidence">
      {conditional ? "Conditional · " : ""}Own {Math.round(ownCoverage * 5)}/5 · Opponent{" "}
      {Math.round(opponentCoverage * 5)}/5
    </small>
  );
}

function WeekPreview({
  row,
  team,
  strategy,
  allowConditional,
}: {
  row: Week;
  team: SnapshotTeam;
  strategy: string;
  allowConditional: boolean;
}) {
  const [open, setOpen] = useState(false);
  const recommended = row.projection?.recommended;
  const forecast = recommended?.projection.optimalPairing;
  const projected = !completed(row) && forecast;
  const rotationQuery =
    row.projection?.rotationApplied && recommended
      ? recommended.player_ids.map((id) => "&rotationPlayer=" + encodeURIComponent(String(id))).join("")
      : "";
  const conditional = !!(
    projected &&
    recommended &&
    (projected.ownCoverage < 1 ||
      recommended.player_ids.some((id) => row.projection?.playerById.get(id)?.provisional_skill) ||
      projected.opponentIds.some(
        (id) => row.projection?.opponents.find((opponent) => opponent.id === id)?.provisional_skill,
      ))
  );
  return (
    <details className="apa-session-week" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="apa-outlook-columns">
        <span>
          <small className="apa-outlook-mobile-label">Week </small>
          {row.match.week ?? "?"}
        </span>
        <strong>{row.opponent}</strong>
        <WeekScore row={row} />
        <span
          className="apa-outlook-probability"
          data-tone={projected ? Math.sign(projected.score - projected.opponentScore) : 0}
        >
          <small className="apa-outlook-mobile-label">Win probability </small>
          {projected ? (projected.winProbability * 100).toFixed(1) + "%" : "—"}
        </span>
        <span>
          <small className="apa-outlook-mobile-label">Lineup SL </small>
          {recommended?.total_skill ?? "—"}
        </span>
        <span className="apa-outlook-note">
          {weekNote(row)}
          {projected && (
            <WeekEvidence
              ownCoverage={projected.ownCoverage}
              opponentCoverage={projected.opponentCoverage}
              conditional={conditional}
            />
          )}
        </span>
        <span aria-hidden="true" className="apa-outlook-chevron" />
      </summary>
      <div className="apa-outlook-expanded">
        {row.projection?.rotationRepeated && (
          <p className="apa-muted">No different lineup satisfies the current evidence and saved lineup constraints.</p>
        )}
        {row.planError && <p role="alert">Unable to load saved match plan. Projection excluded.</p>}
        {row.projection?.blockedByEvidence && (
          <p>No supported recommendation. Enable conditional scenarios to explore less-supported lineups.</p>
        )}
        {open && row.projection && recommended && projected && (
          <>
            <h3>Recommended lineup vs. {row.opponent}</h3>
            <div className="apa-outlook-pairing">
              <LineupScenario {...row.projection} lineup={recommended} recommendedPairing={projected} />
              <aside className="apa-outlook-pairing-summary">
                <small>Most likely team score (recommended)</small>
                <strong>{formatProjectedScore(projected.mostLikelyScores)}</strong>
                <span>{(projected.winProbability * 100).toFixed(1)}% win probability (recommended)</span>
                <span>Meets 23-rule (total SL: {recommended.total_skill})</span>
                <hr />
                <small>All-pairings risk (same lineup)</small>
                <strong>{formatProjectedScore(recommended.projection.mostLikelyScores)}</strong>
                <small>Most likely team score across pairings</small>
                <span>{(recommended.projection.winProbability * 100).toFixed(1)}% win probability (all pairings)</span>
                {recommended.projection.worstPairing && (
                  <span>
                    Worst-margin pairing score:{" "}
                    {formatProjectedScore(recommended.projection.worstPairing.mostLikelyScores)}
                  </span>
                )}
                <small>
                  {row.projection.opponentWeights.source === "historical"
                    ? `Smoothed opponent lineup usage (${row.projection.opponentWeights.sampleSize} historical matches); pairing orders uniform.`
                    : "No usable prior opponent lineups; equal weighting across legal lineups and orders."}
                </small>
              </aside>
            </div>
          </>
        )}
        <Link
          to={
            completed(row)
              ? `/matches/${team.external_id}/${row.match.external_id}`
              : `/lineups?team=${encodeURIComponent(team.external_id)}&match=${encodeURIComponent(row.match.external_id)}&strategy=${encodeURIComponent(strategy)}${allowConditional ? "&conditional=1" : ""}${rotationQuery}`
          }
        >
          {completed(row) ? "View match details" : "View match plan"}
        </Link>
      </div>
    </details>
  );
}

export default function SessionOutlookScreen() {
  const [snapshot, setSnapshot] = useState<LeagueSnapshot | null>(null);
  const [error, setError] = useState("");
  const [strategy, setStrategy] = useState(DEFAULT_LINEUP_STRATEGY);
  const [allowConditional, setAllowConditional] = useState(false);
  const [balancedRotation, setBalancedRotation] = useState(false);
  const teams = snapshot?.teams || [];
  const [team, select] = useSnapshotTeam(teams);
  useEffect(() => {
    const abort = new AbortController();
    readJson<LeagueSnapshot>("/api/league-snapshot", abort.signal)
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
  return (
    <div className="apa-session-outlook">
      <header className="apa-outlook-header">
        <div>
          <h1>Session Outlook</h1>
          <p className="apa-muted">Full session forecast and weekly lineup recommendations.</p>
        </div>
        {team && (
          <label className="apa-live-select">
            Projection strategy
            <select value={strategy} onChange={(event) => setStrategy(event.target.value)}>
              {Object.entries(strategyLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        )}
      </header>
      {error && <p role="alert">{error}</p>}
      {!snapshot && !error && <p>Loading session…</p>}
      {snapshot && !team && <p>No synchronized team available.</p>}
      {team && snapshot && (
        <>
          <div className="apa-outlook-team">
            <TeamSelect id="session-outlook-team" teams={teams} selectedId={team.external_id} onChange={select} />
            <span>{[team.session_name, team.session_year].filter(Boolean).join(" ") || "Session unavailable"}</span>
          </div>
          <label className="apa-live-select">
            Session lineup approach
            <select
              value={balancedRotation ? "rotation" : "best"}
              onChange={(event) => setBalancedRotation(event.target.value === "rotation")}
            >
              <option value="best">Best lineup each week</option>
              <option value="rotation">Balanced rotation</option>
            </select>
          </label>
          <label className="apa-live-select">
            <input
              type="checkbox"
              checked={allowConditional}
              onChange={(event) => setAllowConditional(event.target.checked)}
            />
            Allow less-supported lineups
          </label>
          <SessionForecast
            key={team.external_id + ":" + strategy + ":" + allowConditional + ":" + balancedRotation}
            team={team}
            snapshot={snapshot}
            strategy={strategy}
            allowConditional={allowConditional}
            balancedRotation={balancedRotation}
          />
        </>
      )}
    </div>
  );
}
