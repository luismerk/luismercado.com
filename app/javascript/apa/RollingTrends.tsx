import { useState } from "react";
import { choice, number } from "./practicePresentation";
import type { practiceStatistics } from "./practiceStatistics";
type PracticeStats = ReturnType<typeof practiceStatistics>;
type TrendMetric = "winRate" | "innings" | "defenses" | "scratches" | "pointsPerInning";
type TrendRow = {
  date: string;
  racks: number;
  winRate: number | null;
  scratchRacks?: number;
  nineRacks?: number;
} & Partial<Record<Exclude<TrendMetric, "winRate">, number | null>>;

export function RollingTrends({ rolling, rollingMatches }: Pick<PracticeStats, "rolling" | "rollingMatches">) {
  const [matchMode, setMatchMode] = useState(false);
  const [matchSize, setMatchSize] = useState(10);
  const [size, setSize] = useState(25);
  const [metric, setMetric] = useState<TrendMetric>("winRate");
  const labels = {
    winRate: "Rack win rate (%)",
    innings: "Innings per rack",
    defenses: "Defenses per rack",
    scratches: "Scratches per tracked rack",
    pointsPerInning: "9-ball points per inning",
  };
  const selectedWindow = matchMode
    ? rollingMatches.find((item) => item.size === matchSize)
    : rolling.find((item) => item.size === size);
  const rows: TrendRow[] = selectedWindow?.rows ?? [];
  const unit = matchMode ? "matches" : "racks";
  const activeMetric = matchMode ? "winRate" : metric;
  const values = rows.map((row) => row[activeMetric]);
  const max = activeMetric === "winRate" ? 100 : Math.max(1, ...values.filter((value) => value != null));
  const x = (index: number) => 12 + (index * 296) / Math.max(1, rows.length - 1);
  const y = (value: number) => 112 - (value * 100) / max;
  const last = rows.at(-1);
  return (
    <section className="apa-card">
      <h2>Rolling performance trends</h2>
      <label>
        Basis{" "}
        <select value={matchMode ? "matches" : "racks"} onChange={(e) => setMatchMode(e.target.value === "matches")}>
          <option value="racks">Racks</option>
          <option value="matches">Completed matches</option>
        </select>
      </label>
      {matchMode ? (
        <label>
          Window{" "}
          <select value={matchSize} onChange={(e) => setMatchSize(Number(e.target.value))}>
            {[5, 10, 25].map((n) => (
              <option key={n} value={n}>
                {n} matches
              </option>
            ))}
          </select>
        </label>
      ) : (
        <RackTrendOptions size={size} setSize={setSize} metric={metric} setMetric={setMetric} labels={labels} />
      )}
      <TrendWindowSummary last={last} activeMetric={activeMetric} unit={unit} matchMode={matchMode} metric={metric} />
      {values.some((value) => value != null) ? (
        <RollingTrendPlot
          matchMode={matchMode}
          labels={labels}
          metric={metric}
          rows={rows}
          unit={unit}
          values={values}
          x={x}
          y={y}
          max={max}
        />
      ) : (
        <p className="apa-muted">No recorded data for this metric.</p>
      )}
      <p className="apa-muted">
        Last {rows.length} rolling observations, oldest to newest.{" "}
        {matchMode
          ? "Early windows use available completed matches. Ties count as non-wins; rotating sessions are excluded."
          : "Early windows use available racks. Missing scratches are excluded, " +
            "and points per inning uses only 9-ball racks with positive innings."}
      </p>
    </section>
  );
}

function RollingTrendPlot({
  matchMode,
  labels,
  metric,
  rows,
  unit,
  values,
  x,
  y,
  max,
}: {
  matchMode: boolean;
  labels: { winRate: string; innings: string; defenses: string; scratches: string; pointsPerInning: string };
  metric: TrendMetric;
  rows: TrendRow[];
  unit: "matches" | "racks";
  values: (number | null | undefined)[];
  x: (index: number) => number;
  y: (value: number) => number;
  max: number;
}) {
  return (
    <svg
      viewBox="0 0 320 132"
      width="100%"
      role="img"
      aria-label={
        (matchMode ? "Match win rate" : labels[metric]) + " over the last " + rows.length + " qualifying " + unit
      }
    >
      <path d="M12 12 V112 H308" stroke="currentColor" fill="none" opacity=".4" />
      {values.map(
        (value, index) =>
          value != null && (
            <g key={index}>
              {index > 0 && values[index - 1] != null && (
                <line
                  x1={x(index - 1)}
                  y1={y(values[index - 1] ?? 0)}
                  x2={x(index)}
                  y2={y(value)}
                  stroke="currentColor"
                  strokeWidth="2"
                />
              )}
              <circle cx={x(index)} cy={y(value)} r="2" fill="currentColor">
                <title>{`${rows[index].date}: ${number(value)} (${rows[index].racks} ${unit})`}</title>
              </circle>
            </g>
          ),
      )}
      <text x="15" y="10" fontSize="9" fill="currentColor">
        {number(max)}
      </text>
      <text x="15" y="125" fontSize="9" fill="currentColor">
        0
      </text>
    </svg>
  );
}

function RackTrendOptions({
  size,
  setSize,
  metric,
  setMetric,
  labels,
}: {
  size: number;
  setSize: import("react").Dispatch<import("react").SetStateAction<number>>;
  metric: TrendMetric;
  setMetric: import("react").Dispatch<import("react").SetStateAction<TrendMetric>>;
  labels: { winRate: string; innings: string; defenses: string; scratches: string; pointsPerInning: string };
}) {
  return (
    <>
      <label>
        Window{" "}
        <select value={size} onChange={(e) => setSize(Number(e.target.value))}>
          {[10, 25, 50].map((n) => (
            <option key={n} value={n}>
              {n} racks
            </option>
          ))}
        </select>
      </label>
      <label>
        Metric{" "}
        <select
          value={metric}
          onChange={(e) =>
            setMetric(
              choice(e.target.value, ["winRate", "innings", "defenses", "scratches", "pointsPerInning"], metric),
            )
          }
        >
          {Object.entries(labels).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}

function TrendWindowSummary({
  last,
  activeMetric,
  unit,
  matchMode,
  metric,
}: {
  last: TrendRow | undefined;
  activeMetric: TrendMetric;
  unit: "matches" | "racks";
  matchMode: boolean;
  metric: TrendMetric;
}) {
  const latest = number(last?.[activeMetric], activeMetric === "winRate" ? "%" : "");
  return (
    <p>
      <strong>{latest}</strong> · {last?.racks || 0} {unit} in latest window
      {!matchMode && metric === "scratches" && " · " + (last?.scratchRacks || 0) + " tracked"}
      {!matchMode && metric === "pointsPerInning" && " · " + (last?.nineRacks || 0) + " eligible 9-ball racks"}
    </p>
  );
}
