import type { EvidenceMap } from "../types/apa.ts";
import { useState } from "react";
import { replayTeamPredictions, MAX_REPLAY_MATCHES } from "./teamPredictionReplay";

const decimal = (value: number | null) => (value === null ? "—" : value.toFixed(3));
const percent = (value: number | null) => (value === null ? "—" : (value * 100).toFixed(1) + "%");

export default function TeamPredictionReplayPanel({ history }: { history?: EvidenceMap }) {
  const [result, setResult] = useState<ReturnType<typeof replayTeamPredictions> | null>(null);
  const [after, setAfter] = useState("");
  const [error, setError] = useState("");
  function run() {
    try {
      setResult(replayTeamPredictions(history ?? {}, { after: after ? Date.parse(after + "T00:00:00Z") : undefined }));
      setError("");
    } catch (failure) {
      setResult(null);
      setError(failure instanceof Error ? failure.message : String(failure));
    }
  }
  return (
    <section className="apa-card apa-strategy-analysis">
      <h2>Current model · team-match replay</h2>
      <p className="apa-muted">
        Replay up to {MAX_REPLAY_MATCHES} latest complete five-position team matches in the selected dataset, using the
        actual historical players and skill levels and only results strictly earlier than each match. Compare the
        planner’s current score model with a neutral baseline and its previous uniform prior. Team totals exclude bonus
        points.
      </p>
      <label className="apa-live-select">
        Evaluate matches after (optional, UTC)
        <input
          type="date"
          value={after}
          onChange={(event) => {
            setAfter(event.target.value);
            setResult(null);
          }}
        />
      </label>
      <button type="button" className="apa-secondary" onClick={run} disabled={!history}>
        Run team replay
      </button>
      {error && <p role="alert">{error}</p>}
      {result && <ReplayResult result={result} />}
      <p className="apa-muted">
        Historical actual pairings are not prospective optimized lineup forecasts. Imported data is not a frozen
        point-in-time snapshot, and repeated historical evaluation is exploratory. A later date filter does not record
        forecasts before play. No automatic model changes.
      </p>
    </section>
  );
}

function ReplayResult({ result }: { result: ReturnType<typeof replayTeamPredictions> }) {
  const production = result.models[2];
  return (
    <>
      <p role="status">
        {result.count} of {result.available} eligible complete team matches evaluated · {result.excluded} partial or
        inconsistent identified team matches excluded.
      </p>
      {result.count === 0 ? (
        <p>No complete team matches in this evaluation period.</p>
      ) : (
        <>
          <p>
            {new Date(result.first!).toLocaleDateString()} – {new Date(result.last!).toLocaleDateString()} ·{" "}
            {result.positions} individual positions · {result.ownCovered} with focal-player evidence ·{" "}
            {result.bothCovered} with both-side evidence.
          </p>
          <div className="apa-projection-scroll">
            <table className="apa-ranking-table">
              <thead>
                <tr>
                  <th>Model</th>
                  <th>Joint score loss ↓</th>
                  <th>Win Brier ↓</th>
                  <th>W/T/L Brier ↓</th>
                  <th>Points MAE ↓</th>
                  <th>Exact score ↑</th>
                </tr>
              </thead>
              <tbody>
                {result.models.map((model) => (
                  <tr key={model.name}>
                    <th scope="row">{model.name}</th>
                    <td>{decimal(model.scoreLoss)}</td>
                    <td>{decimal(model.winBrier)}</td>
                    <td>{decimal(model.outcomeBrier)}</td>
                    <td>{decimal(model.pointsMAE)}</td>
                    <td>{percent(model.exactScore)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {result.interval ? (
            <p>
              Paired score-loss improvement over uniform prior: {decimal(result.interval.difference)} · exploratory 95%
              bootstrap interval {decimal(result.interval.lower)} to {decimal(result.interval.upper)}.
            </p>
          ) : (
            <p>Insufficient team matches for a paired interval.</p>
          )}
          <h3>Current model · win calibration</h3>
          <div className="apa-projection-scroll">
            <table className="apa-ranking-table">
              <thead>
                <tr>
                  <th>Predicted win band</th>
                  <th>Team sides</th>
                  <th>Average forecast</th>
                  <th>Observed wins</th>
                </tr>
              </thead>
              <tbody>
                {production.bins.map((bin) => (
                  <tr key={bin.lower}>
                    <th scope="row">
                      {bin.lower}–{bin.upper}%
                    </th>
                    <td>{bin.count}</td>
                    <td>{percent(bin.predicted)}</td>
                    <td>{percent(bin.actual)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="apa-muted">
            Win Brier and calibration include both team perspectives; W/T/L Brier measures all three outcomes. Tied
            modal scores share exact-hit credit. Empty bins and unavailable scores are not treated as zero. Resampling
            uses whole matches, not individual positions; repeated teams may still be correlated.
          </p>
        </>
      )}
    </>
  );
}
