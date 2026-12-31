import type { DivisionEvidence, SnapshotTeam } from "../types/apa.ts";
import type { Week } from "./SessionOutlookScreen";
import { divisionStandings } from "./DivisionStandings";

function forecast(row: Week) {
  return row.projection?.recommended?.projection.optimalPairing;
}

function totals(weeks: Week[], count: number) {
  const covered = weeks.filter((row) => row.actual !== undefined || forecast(row)).length;
  const actual = weeks.reduce((sum, row) => sum + (row.actual ?? 0), 0);
  const expected = weeks.reduce((sum, row) => sum + (forecast(row)?.score ?? 0), 0);
  return { covered, actual, expected, full: count > 0 && covered === count };
}

function record(weeks: Week[]) {
  const result = { wins: 0, losses: 0, ties: 0, count: 0 };
  for (const row of weeks) {
    const prediction = forecast(row);
    if (row.actual !== undefined && row.opponentActual !== undefined) {
      result.wins += Number(row.actual > row.opponentActual);
      result.losses += Number(row.actual < row.opponentActual);
      result.ties += Number(row.actual === row.opponentActual);
    } else if (prediction) {
      result.wins += prediction.winProbability;
      result.losses += prediction.lossProbability;
      result.ties += prediction.tieProbability;
    } else {
      continue;
    }
    result.count++;
  }
  return result;
}

function Metric({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <section className="apa-card apa-outlook-metric">
      <small>{label}</small>
      <strong>{value}</strong>
      <span>{note}</span>
    </section>
  );
}

export function SessionMetrics({ weeks, matchCount }: { weeks: Week[]; matchCount: number }) {
  const { covered, actual, expected, full } = totals(weeks, matchCount);
  const results = record(weeks);
  const projected = weeks.flatMap((row) => {
    const prediction = forecast(row);
    return prediction ? [prediction.coverage] : [];
  });
  const evidence = projected.length
    ? ((100 * projected.reduce((sum, value) => sum + value, 0)) / projected.length).toFixed(0) + "%"
    : "—";
  return (
    <div className="apa-session-metrics">
      <Metric
        label={full ? "Projected session points" : "Covered points only"}
        value={covered ? (actual + expected).toFixed(1) : "—"}
        note={covered ? `${actual} actual · ${expected.toFixed(1)} expected remaining` : "No covered scores"}
      />
      <Metric
        label="Expected session record"
        value={results.count ? `${results.wins.toFixed(1)} – ${results.losses.toFixed(1)}` : "—"}
        note={
          results.count
            ? `${results.ties.toFixed(1)} ties · ${results.count}/${matchCount} matches`
            : "Wins / losses unavailable"
        }
      />
      <Metric label="Projected finish" value="—" note="Division finish forecast unavailable" />
      <Metric
        label="Evidence coverage"
        value={evidence}
        note={`${covered} / ${matchCount} matches covered · recommended matchup coverage`}
      />
    </div>
  );
}

type ChartPoint = { index: number; value: number; lower: number; upper: number; projected: boolean };

function quantile(distribution: number[], target: number) {
  let cumulative = 0;
  return distribution.findIndex((probability) => {
    cumulative += probability;
    return cumulative >= target;
  });
}

function chartPoints(weeks: Week[]) {
  let total = 0;
  let actual = 0;
  let distribution = [1];
  const points: (ChartPoint | null)[] = [{ index: 0, value: 0, lower: 0, upper: 0, projected: false }];
  weeks.forEach((row, index) => {
    const prediction = forecast(row);
    const value = row.actual ?? prediction?.score;
    if (value === undefined) {
      points.push(null);
      return;
    }
    total += value;
    if (row.actual !== undefined) {
      actual += row.actual;
    } else if (prediction) {
      const probabilities = prediction.pointProbabilities;
      const next = Array<number>(distribution.length + probabilities.length - 1).fill(0);
      distribution.forEach((weight, i) => {
        probabilities.forEach((probability, j) => {
          next[i + j] += weight * probability;
        });
      });
      distribution = next;
    }
    points.push({
      index: index + 1,
      value: total,
      lower: actual + quantile(distribution, 0.1),
      upper: actual + quantile(distribution, 0.9),
      projected: distribution.length > 1,
    });
  });
  return points;
}

function ForecastRange({ points }: { points: (ChartPoint | null)[] }) {
  const last = points.filter((point): point is ChartPoint => point !== null).at(-1);
  return last && last.projected ? (
    <>
      {last.lower}–{last.upper} pts
    </>
  ) : (
    <>—</>
  );
}

function standing(team: SnapshotTeam, evidence?: DivisionEvidence) {
  if (
    !evidence?.membership_complete ||
    evidence.teams.length !== evidence.expected_team_count ||
    !evidence.teams.every((row) => row.schedule_imported)
  ) {
    return "Unavailable";
  }
  const rows = divisionStandings(evidence);
  const own = rows.find((row) => row.external_id === team.external_id);
  if (!own?.played) {
    return "Unavailable";
  }
  const rank = rows.filter((row) => row.points > own.points).length + 1;
  return `#${rank} (${own.points} pts)`;
}

export function SessionForecastPanel({
  weeks,
  team,
  evidence,
}: {
  weeks: Week[];
  team: SnapshotTeam;
  evidence?: DivisionEvidence;
}) {
  const count = team.schedule?.matches?.length ?? 0;
  const { covered, actual, expected, full } = totals(weeks, count);
  return (
    <section className="apa-card apa-outlook-forecast">
      <h2>Session forecast</h2>
      <dl>
        <dt>Total teams</dt>
        <dd>{evidence?.expected_team_count ?? "—"}</dd>
        <dt>Scheduled matches</dt>
        <dd>{count || "—"}</dd>
        <dt>Synced points position</dt>
        <dd>{standing(team, evidence)}</dd>
        <dt>{full ? "Projected final points" : "Covered points"}</dt>
        <dd>{covered ? (actual + expected).toFixed(1) : "—"}</dd>
        <dt>Central 80% range (covered)</dt>
        <dd>
          <ForecastRange points={chartPoints(weeks)} />
        </dd>
        <dt>Session win probability</dt>
        <dd>Unavailable</dd>
      </dl>
      <p className="apa-muted">
        Synced standings are provisional; official tiebreakers are not applied. Forecast is conditional on the
        recommended pairings occurring; it assumes independent outcomes and fixed skill levels.
      </p>
    </section>
  );
}

type ChartScale = { x: (index: number) => number; y: (value: number) => number };

function ChartSegment({ previous, point, scale }: { previous: ChartPoint; point: ChartPoint; scale: ChartScale }) {
  const { x, y } = scale;
  return (
    <>
      {point.projected && (
        <polygon
          className="apa-outlook-band"
          points={`${x(previous.index)},${y(previous.lower)} ${x(point.index)},${y(point.lower)} ${x(point.index)},${y(point.upper)} ${x(previous.index)},${y(previous.upper)}`}
        />
      )}
      <line
        className={point.projected ? "apa-outlook-projected-line" : "apa-outlook-actual-line"}
        x1={x(previous.index)}
        y1={y(previous.value)}
        x2={x(point.index)}
        y2={y(point.value)}
      />
    </>
  );
}

function PointsChart({ weeks, matchCount }: { weeks: Week[]; matchCount: number }) {
  const points = chartPoints(weeks);
  const max = Math.max(5, ...points.map((point) => point?.upper ?? 0), ...points.map((point) => point?.value ?? 0));
  const top = Math.ceil(max / 5) * 5;
  const scale = {
    x: (index: number) => 48 + (index * 672) / Math.max(1, matchCount),
    y: (value: number) => 192 - (value * 168) / top,
  };
  const { x, y } = scale;
  return (
    <div className="apa-outlook-chart-scroll">
      <svg
        className="apa-outlook-chart"
        viewBox="0 0 750 232"
        role="img"
        aria-label="Cumulative covered points: actual solid, projected dashed, central 80% interval"
      >
        {Array.from({ length: 6 }, (_, index) => {
          const value = (index * top) / 5;
          return (
            <g key={index}>
              <line className="apa-outlook-gridline" x1="48" x2="720" y1={y(value)} y2={y(value)} />
              <text x="39" y={y(value) + 4} textAnchor="end">
                {value}
              </text>
            </g>
          );
        })}
        {points.map((point, index) => {
          const previous = points[index - 1];
          return point && previous ? (
            <ChartSegment key={index} point={point} previous={previous} scale={scale} />
          ) : null;
        })}
        {points.map((point, index) =>
          point && index > 0 ? (
            <circle key={index} className="apa-outlook-dot" cx={x(index)} cy={y(point.value)} r="4">
              <title>
                {point.projected ? "Projected" : "Actual"}: {point.value.toFixed(1)} covered points
              </title>
            </circle>
          ) : null,
        )}
        {weeks.map((row, index) => (
          <text key={row.match.external_id} x={x(index + 1)} y="210" textAnchor="middle">
            {row.match.week ?? "?"}
          </text>
        ))}
        <text x="384" y="229" textAnchor="middle">
          Week
        </text>
        <text transform="translate(12 110) rotate(-90)" textAnchor="middle">
          Points
        </text>
      </svg>
    </div>
  );
}

export function CumulativePoints({ weeks, matchCount }: { weeks: Week[]; matchCount: number }) {
  return (
    <section className="apa-card apa-outlook-points">
      <h2>Cumulative covered points</h2>
      {weeks.some((row) => row.actual !== undefined || forecast(row)) ? (
        <PointsChart weeks={weeks} matchCount={matchCount} />
      ) : (
        <p className="apa-muted">No actual or projected points available.</p>
      )}
      <div className="apa-outlook-legend">
        <span>
          <i />
          Actual points
        </span>
        <span>
          <i />
          Recommended-pairing projection
        </span>
        <span>
          <i />
          Central 80% range
        </span>
      </div>
      <p className="apa-muted">
        Missing weeks are excluded, not estimated as zero. Totals after gaps include covered matches only. Once
        projected points enter the total, the cumulative line remains a forecast.
      </p>
    </section>
  );
}
