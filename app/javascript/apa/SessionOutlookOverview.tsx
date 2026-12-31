import type { DivisionEvidence, SnapshotTeam } from "../types/apa.ts";
import type { Week } from "./SessionOutlookScreen";
import { divisionStandings } from "./DivisionStandings";
import { convolvePoints, modalPoints, mostLikelyRecords } from "./sessionOutlookMath";

function forecast(row: Week) {
  return row.projection?.recommended?.projection.optimalPairing;
}

function totals(weeks: Week[], count: number) {
  const covered = weeks.filter((row) => row.actual !== undefined || forecast(row)).length;
  const actual = weeks.reduce((sum, row) => sum + (row.actual ?? 0), 0);
  const total =
    chartPoints(weeks)
      .filter((point) => point !== null)
      .at(-1)?.value ?? 0;
  return { covered, actual, total, full: count > 0 && covered === count };
}

function record(weeks: Week[]) {
  const outcomes = weeks.flatMap((row) => {
    if (row.actual !== undefined && row.opponentActual !== undefined) {
      return [
        {
          winProbability: Number(row.actual > row.opponentActual),
          lossProbability: Number(row.actual < row.opponentActual),
          tieProbability: Number(row.actual === row.opponentActual),
        },
      ];
    }
    const prediction = forecast(row);
    return prediction ? [prediction] : [];
  });
  return { modes: mostLikelyRecords(outcomes), count: outcomes.length };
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
  const { covered, actual, total, full } = totals(weeks, matchCount);
  const results = record(weeks);
  const projected = weeks.flatMap((row) => {
    const prediction = forecast(row);
    return prediction ? [prediction.ownCoverage] : [];
  });
  const evidence = projected.length
    ? ((100 * projected.reduce((sum, value) => sum + value, 0)) / projected.length).toFixed(0) + "%"
    : "—";
  return (
    <div className="apa-session-metrics">
      <Metric
        label={full ? "Projected session points" : "Covered points only"}
        value={covered ? String(total) : "—"}
        note={covered ? `${actual} actual · ${total - actual} most likely remaining` : "No covered scores"}
      />
      <Metric
        label="Projected session record"
        value={
          results.count
            ? results.modes.map(({ wins, losses, ties }) => [wins, losses, ties].join(" – ")).join(" / ")
            : "—"
        }
        note={
          results.count ? `W – L – T · ${results.count}/${matchCount} matches covered` : "Wins / losses unavailable"
        }
      />
      <Metric label="Projected finish" value="—" note="Division finish forecast unavailable" />
      <Metric
        label="Own-player evidence"
        value={evidence}
        note={`${covered} / ${matchCount} matches covered · recommended own-player coverage`}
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
  let actual = 0;
  let distribution = [1];
  const points: (ChartPoint | null)[] = [{ index: 0, value: 0, lower: 0, upper: 0, projected: false }];
  weeks.forEach((row, index) => {
    const prediction = forecast(row);
    if (row.actual === undefined && !prediction) {
      points.push(null);
      return;
    }
    if (row.actual !== undefined) {
      actual += row.actual;
    } else if (prediction) {
      distribution = convolvePoints(distribution, prediction.pointProbabilities);
    }
    points.push({
      index: index + 1,
      value: actual + modalPoints(distribution),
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
  const { covered, total, full } = totals(weeks, count);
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
        <dd>{covered ? total : "—"}</dd>
        <dt>Central 80% range (covered)</dt>
        <dd>
          <ForecastRange points={chartPoints(weeks)} />
        </dd>
        <dt>Session win probability</dt>
        <dd>Unavailable</dd>
      </dl>
      <p className="apa-muted">
        Synced standings are provisional; official tiebreakers are not applied. Projected points and the record are the
        most likely whole-number totals, not rounded averages. Forecast assumes independent outcomes, fixed skill levels
        and recommended pairings occurring.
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
                {point.projected ? "Projected" : "Actual"}: {point.value} covered points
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
