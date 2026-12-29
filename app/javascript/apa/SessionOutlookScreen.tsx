import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { LeagueSnapshot, SnapshotTeam, ScheduleMatch } from "../types/apa.ts";
import { timestamp } from "../types/apa.ts";
import { lineupPlanningModel, readJson } from "./lineupPlanning";
import { planningPlayer } from "./lineupCombinations";
import { LineupScenario } from "./LineupScenario";
import TeamSelect from "./TeamSelect";
import { useSnapshotTeam } from "./useSnapshotTeam";
import DivisionStandings from "./DivisionStandings";
import "./sessionOutlook.css";

type Projection = ReturnType<typeof lineupPlanningModel>;
type Week = {
  match: ScheduleMatch;
  opponent: string;
  actual?: number;
  opponentActual?: number;
  projection?: Projection;
  planError?: boolean;
};

async function projectWeek(
  team: SnapshotTeam,
  match: ScheduleMatch,
  snapshot: LeagueSnapshot,
  strategy: string,
  signal: AbortSignal,
): Promise<Week> {
  const home = match.home?.external_id === team.external_id;
  const opponent = (home ? match.away : match.home)?.name || "Opponent unavailable";
  const row: Week = { match, opponent };
  if (match.scored || match.status === "COMPLETED") {
    const score = home ? match.scores?.home : match.scores?.away;
    const opponentScore = home ? match.scores?.away : match.scores?.home;
    return { ...row, actual: score ?? undefined, opponentActual: opponentScore ?? undefined };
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
    }),
  };
}

function SessionForecast({
  team,
  snapshot,
  strategy,
}: {
  team: SnapshotTeam;
  snapshot: LeagueSnapshot;
  strategy: string;
}) {
  const [weeks, setWeeks] = useState<Week[]>([]);
  const matches = team.schedule?.matches || [];
  useEffect(() => {
    const ordered = [...(team.schedule?.matches || [])].sort(
      (a, b) => (a.week ?? 0) - (b.week ?? 0) || timestamp(a.starts_at) - timestamp(b.starts_at),
    );
    const abort = new AbortController();
    let index = 0;
    let timer: ReturnType<typeof setTimeout>;
    async function next() {
      if (index >= ordered.length) {
        return;
      }
      const row = await projectWeek(team, ordered[index++], snapshot, strategy, abort.signal);
      if (abort.signal.aborted) {
        return;
      }
      setWeeks((previous) => [...previous, row]);
      timer = setTimeout(next, 0);
    }
    timer = setTimeout(next, 0);
    return () => {
      abort.abort();
      clearTimeout(timer);
    };
  }, [team, snapshot, strategy]);
  const actual = weeks.reduce((sum, row) => sum + (row.actual ?? 0), 0);
  const expected = weeks.reduce((sum, row) => sum + (row.projection?.recommended?.projection.average ?? 0), 0);
  const covered = weeks.filter((row) => row.actual !== undefined || row.projection?.recommended).length;
  return (
    <>
      <p className="apa-muted">
        Independent weekly recommendations respect saved availability and required players. Future skill changes are not
        included.
      </p>
      <div className="apa-session-metrics">
        <section className="apa-card">
          <small>Actual points</small>
          <h2>{actual}</h2>
        </section>
        <section className="apa-card">
          <small>Expected remaining points</small>
          <h2>{expected.toFixed(1)}</h2>
        </section>
        <section className="apa-card">
          <small>{covered === matches.length ? "Projected session points" : "Covered points only"}</small>
          <h2>{(actual + expected).toFixed(1)}</h2>
        </section>
        <section className="apa-card">
          <small>Schedule coverage</small>
          <h2>
            {covered} / {matches.length}
          </h2>
        </section>
      </div>
      {weeks.length < matches.length && (
        <p role="status">
          Calculating weekly projections… {weeks.length} / {matches.length}
        </p>
      )}
      <SessionRecord weeks={weeks} />
      <CumulativePoints weeks={weeks} />
      <DivisionStandings evidence={snapshot.division_evidence?.[team.external_id]} />
      <section className="apa-card">
        <h2>Weekly lineup projections</h2>
        {!matches.length && <p>No synchronized schedule available.</p>}
        {weeks.map((row) => (
          <WeekPreview key={row.match.external_id} row={row} team={team} />
        ))}
      </section>
    </>
  );
}

function SessionRecord({ weeks }: { weeks: Week[] }) {
  const record = weeks.reduce(
    (total, row) => {
      if (row.actual !== undefined && row.opponentActual !== undefined) {
        total.wins += Number(row.actual > row.opponentActual);
        total.losses += Number(row.actual < row.opponentActual);
        total.ties += Number(row.actual === row.opponentActual);
      } else if (row.projection?.recommended) {
        const forecast = row.projection.recommended.projection;
        total.wins += forecast.winProbability;
        total.losses += forecast.lossProbability;
        total.ties += forecast.tieProbability;
      }
      return total;
    },
    { wins: 0, losses: 0, ties: 0 },
  );
  return (
    <section className="apa-card">
      <h2>Expected session record</h2>
      <p>
        {record.wins.toFixed(1)} wins · {record.losses.toFixed(1)} losses · {record.ties.toFixed(1)} ties
      </p>
      <p className="apa-muted">Based on covered matches only. Fractional results are sums of probabilities.</p>
    </section>
  );
}

function forecastRange(weeks: Week[]) {
  let distribution = [1];
  for (const row of weeks) {
    const probabilities = row.projection?.recommended?.projection.pointProbabilities;
    if (!probabilities) {
      continue;
    }
    const next = Array<number>(distribution.length + probabilities.length - 1).fill(0);
    distribution.forEach((weight, i) => {
      probabilities.forEach((probability, j) => {
        next[i + j] += weight * probability;
      });
    });
    distribution = next;
  }
  const quantile = (target: number) => {
    let cumulative = 0;
    return distribution.findIndex((probability) => {
      cumulative += probability;
      return cumulative >= target;
    });
  };
  const actual = weeks.reduce((sum, row) => sum + (row.actual ?? 0), 0);
  return [actual + quantile(0.1), actual + quantile(0.9)];
}

function CumulativePoints({ weeks }: { weeks: Week[] }) {
  let total = 0;
  const points = weeks.map((row) => {
    const value = row.actual ?? row.projection?.recommended?.projection.average;
    if (value === undefined) {
      return null;
    }
    total += value;
    return total;
  });
  const max = Math.max(1, total);
  const [lower, upper] = forecastRange(weeks);
  return (
    <section className="apa-card">
      <h2>Cumulative covered points</h2>
      <p className="apa-muted">Missing weeks are excluded, not estimated as zero.</p>
      <p>
        Central 80% forecast range: {lower}–{upper} points
      </p>
      <p className="apa-muted">Assumes independent weekly outcomes and fixed skill levels. Actual results are solid.</p>
      <div className="apa-session-chart">
        {points.map((value, index) => (
          <div key={weeks[index].match.external_id}>
            <small>{value === null ? "—" : value.toFixed(1)}</small>
            <span
              style={{
                height: value === null ? 0 : (120 * value) / max,
                opacity: weeks[index].actual === undefined ? 0.45 : 1,
              }}
            />
            <small>W{weeks[index].match.week ?? "?"}</small>
          </div>
        ))}
      </div>
    </section>
  );
}

function WeekPreview({ row, team }: { row: Week; team: SnapshotTeam }) {
  const [open, setOpen] = useState(false);
  const recommended = row.projection?.recommended;
  const forecast = recommended?.projection;
  return (
    <details className="apa-session-week" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>
        <strong>
          Week {row.match.week ?? "?"} · {row.opponent}
        </strong>
        <span>
          {row.actual !== undefined
            ? row.actual + " actual points"
            : forecast
              ? forecast.average.toFixed(1) + " expected points"
              : "Projection unavailable"}
        </span>
        {forecast && recommended && (
          <span>
            {(forecast.winProbability * 100).toFixed(1)}% win · SL {recommended.total_skill}
          </span>
        )}
      </summary>
      {row.planError && <p role="alert">Unable to load saved match plan. Projection excluded.</p>}
      {open && row.projection && recommended && <LineupScenario {...row.projection} lineup={recommended} />}
      <Link
        to={
          row.actual !== undefined
            ? `/matches/${team.external_id}/${row.match.external_id}`
            : `/lineups?team=${encodeURIComponent(team.external_id)}&match=${encodeURIComponent(row.match.external_id)}`
        }
      >
        View match details or plan
      </Link>
    </details>
  );
}

export default function SessionOutlookScreen() {
  const [snapshot, setSnapshot] = useState<LeagueSnapshot | null>(null);
  const [error, setError] = useState("");
  const [strategy, setStrategy] = useState("points");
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
    <>
      <h1>Session Outlook</h1>
      {error && <p role="alert">{error}</p>}
      {!snapshot && !error && <p>Loading session…</p>}
      {snapshot && !team && <p>No synchronized team available.</p>}
      {team && snapshot && (
        <>
          <TeamSelect id="session-outlook-team" teams={teams} selectedId={team.external_id} onChange={select} />
          <p>
            {team.session_name} {team.session_year}
          </p>
          <label className="apa-live-select">
            Projection strategy
            <select value={strategy} onChange={(event) => setStrategy(event.target.value)}>
              <option value="points">Highest projected points</option>
              <option value="margin">Highest projected margin</option>
              <option value="win">Highest win probability</option>
              <option value="loss">Lowest loss probability</option>
              <option value="upside">Highest winning upside</option>
              <option value="safe">Lowest downside</option>
            </select>
          </label>
          <SessionForecast
            key={team.external_id + ":" + strategy}
            team={team}
            snapshot={snapshot}
            strategy={strategy}
          />
        </>
      )}
    </>
  );
}
