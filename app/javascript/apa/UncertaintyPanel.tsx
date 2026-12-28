import type { EvaluatedModel } from "../types/apaAnalytics.ts";
import { useMemo } from "react";
import { pairedBootstrap } from "./pairedBootstrap";
export default function UncertaintyPanel({
  reference,
  candidate,
  title = "Score loss uncertainty",
  description = "Best validation candidate versus current model.",
}: {
  reference?: EvaluatedModel;
  candidate?: EvaluatedModel;
  title?: string;
  description?: string;
}) {
  const intervals = useMemo(
    () =>
      reference && candidate
        ? (["validation", "test"] as const).map((period) => ({
            period,
            interval: pairedBootstrap(reference[period].losses, candidate[period].losses),
          }))
        : [],
    [reference, candidate],
  );
  if (!intervals.length) {
    return null;
  }
  const fmt = (n: number) => Number(n.toFixed(4)).toFixed(4);
  return (
    <section>
      <h3>{title}</h3>
      <p className="apa-muted">
        {description} Paired 95% percentile bootstrap intervals (2,000 resamples of official team matches). Positive
        differences favor the candidate.
      </p>
      <div className="apa-projection-scroll">
        <table className="apa-ranking-table">
          <thead>
            <tr>
              <th>Period</th>
              <th>Improvement</th>
              <th>95% interval</th>
              <th>Team matches</th>
            </tr>
          </thead>
          <tbody>
            {intervals.map(({ period, interval: i }) => (
              <tr key={period}>
                <td>{period === "test" ? "Exploratory test" : "Validation"}</td>
                <td>{i ? fmt(i.difference) : "—"}</td>
                <td>{i ? fmt(i.lower) + " to " + fmt(i.upper) : "Insufficient evidence"}</td>
                <td>{i?.clusters ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="apa-muted">
        Intervals spanning zero are inconclusive. These exploratory intervals do not correct for model selection,
        repeated players across team matches or temporal dependence; fresh evaluation is required.
      </p>
    </section>
  );
}
