import { average } from "./collectTurnTiming";
import { timingLabel } from "./turnIntervals";

export const TimingComparison = ({
  rows,
  unit,
}: {
  rows: { label: string; values: number[]; tone: string }[];
  unit: string;
}) => {
  const max = Math.max(1, ...rows.map((row) => average(row.values) ?? 0));
  return (
    <div className="timing-comparison">
      {rows.map((row) => {
        const mean = average(row.values);
        return (
          <div key={row.label} className="timing-row">
            <div className="timing-row-label">
              <span>
                {row.label}{" "}
                <small>
                  ({row.values.length} {unit})
                </small>
              </span>
              <strong>{timingLabel(mean)}</strong>
            </div>
            <div className="timing-track" aria-hidden="true">
              <div
                className={`timing-fill timing-${row.tone}`}
                style={{ width: `${mean === null ? 0 : (mean / max) * 100}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
};
