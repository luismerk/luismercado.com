import type { EvaluatedModel } from "../types/apaAnalytics.ts";
import { useState } from "react";
export default function CalibrationChart({ models }: { models: EvaluatedModel[] }) {
  const [name, setName] = useState("current");
  const selected = models.find((m) => m.model.name === name) || models[0];
  if (!selected) {
    return null;
  }
  const x = (p: number) => 45 + 300 * p;
  const y = (p: number) => 230 - 200 * p;
  return (
    <section>
      <h3>Win probability calibration</h3>
      <p className="apa-muted">
        Perfect calibration follows the diagonal. Empty bins are omitted; small bins are noisy.
      </p>
      <label>
        Model{" "}
        <select value={selected.model.name} onChange={(e) => setName(e.target.value)}>
          {models.map((m) => (
            <option key={m.model.name} value={m.model.name}>
              {m.model.name}
            </option>
          ))}
        </select>
      </label>
      {(["validation", "test"] as const).map((period) => {
        const bins = selected[period].calibration.filter(
          (b): b is typeof b & { predicted: number; observed: number } =>
            b.count > 0 && b.predicted != null && b.observed != null,
        );
        return (
          <div key={period}>
            <h4>{period === "validation" ? "Validation" : "Exploratory test"}</h4>
            <CalibrationPlot period={period} y={y} x={x} bins={bins} />
            {!bins.length && <p>No evaluated matches.</p>}
            <CalibrationBins bins={bins} />
          </div>
        );
      })}
    </section>
  );
}

function CalibrationPlot({
  period,
  y,
  x,
  bins,
}: {
  period: "validation" | "test";
  y: (p: number) => number;
  x: (p: number) => number;
  bins: ({ lower: number; upper: number; count: number; predicted: number | null; observed: number | null } & {
    predicted: number;
    observed: number;
  })[];
}) {
  return (
    <svg
      viewBox="0 0 370 270"
      width="100%"
      style={{ maxWidth: 480 }}
      role="img"
      aria-label={period + " observed win frequency versus predicted probability"}
    >
      {[0, 0.25, 0.5, 0.75, 1].map((p) => (
        <g key={p} fill="currentColor" fontSize="10">
          <path d={`M45 ${y(p)} H345 M${x(p)} 30 V230`} stroke="currentColor" opacity=".12" />
          <text x="38" y={y(p) + 4} textAnchor="end">
            {Math.round(p * 100)}%
          </text>
          <text x={x(p)} y="245" textAnchor="middle">
            {Math.round(p * 100)}%
          </text>
        </g>
      ))}
      <path d="M45 230 L345 30" stroke="currentColor" strokeDasharray="5 4" opacity=".6" />
      {bins.map((b) => (
        <circle
          key={b.lower}
          cx={x(b.predicted)}
          cy={y(b.observed)}
          r={Math.min(12, 3 + Math.sqrt(b.count) / 2)}
          fill="#3b82f6"
          stroke="currentColor"
        >
          <title>
            {`${b.count} matches: predicted ${(100 * b.predicted).toFixed(1)}%, ` +
              `observed ${(100 * b.observed).toFixed(1)}%`}
          </title>
        </circle>
      ))}
      <text x="195" y="264" textAnchor="middle" fill="currentColor" fontSize="11">
        Predicted win probability
      </text>
      <text transform="translate(11 130) rotate(-90)" textAnchor="middle" fill="currentColor" fontSize="11">
        Observed win frequency
      </text>
    </svg>
  );
}

function CalibrationBins({
  bins,
}: {
  bins: ({ lower: number; upper: number; count: number; predicted: number | null; observed: number | null } & {
    predicted: number;
    observed: number;
  })[];
}) {
  return (
    <details>
      <summary>Calibration bin counts</summary>
      <div className="apa-projection-scroll">
        <table className="apa-ranking-table">
          <thead>
            <tr>
              <th>Probability bin</th>
              <th>Matches</th>
              <th>Predicted</th>
              <th>Observed</th>
            </tr>
          </thead>
          <tbody>
            {bins.map((b) => (
              <tr key={b.lower}>
                <td>
                  {Math.round(b.lower * 100)}–{Math.round(b.upper * 100)}%
                </td>
                <td>{b.count}</td>
                <td>{(100 * b.predicted).toFixed(1)}%</td>
                <td>{(100 * b.observed).toFixed(1)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
