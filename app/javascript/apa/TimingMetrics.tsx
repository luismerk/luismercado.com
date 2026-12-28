import { average } from "./collectTurnTiming";
import { timingLabel } from "./turnIntervals";

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.length
    ? (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2
    : null;
};

export const TimingMetrics = ({ values, sampleLabel }: { values: number[]; sampleLabel: string }) => (
  <div className="apa-metrics apa-practice-metrics timing-metrics">
    {[
      ["Average", timingLabel(average(values))],
      ["Median", timingLabel(median(values))],
      ["Shortest", timingLabel(values.length ? Math.min(...values) : null)],
      ["Longest", timingLabel(values.length ? Math.max(...values) : null)],
      [sampleLabel, String(values.length)],
    ].map(([label, value]) => (
      <div className="apa-card" key={label}>
        <strong>{value}</strong>
        <span>{label}</span>
      </div>
    ))}
  </div>
);
