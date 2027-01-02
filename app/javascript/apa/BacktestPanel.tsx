import type { Evaluation, Optimization, DatasetCoverage } from "../types/apaAnalytics.ts";
import type { SnapshotTeam, EvidenceMap } from "../types/apa.ts";
import FreshHoldout from "./FreshHoldout";
import UncertaintyPanel from "./UncertaintyPanel";
import CalibrationChart from "./CalibrationChart";
import { useEffect, useRef, useState } from "react";
type BacktestPanelProps = {
  teams: readonly SnapshotTeam[];
  normalizedHistory?: EvidenceMap;
  coverage?: DatasetCoverage;
  dataset?: string;
};

export default function BacktestPanel({ teams, normalizedHistory, coverage, dataset = "broad" }: BacktestPanelProps) {
  const [optimized, setOptimized] = useState<Optimization | null>(null);
  const [optimizationError, setOptimizationError] = useState("");
  function optimize() {
    run(true);
  }
  const [result, setResult] = useState<Evaluation | null>(null);
  const [ran, setRan] = useState(false);
  const [error, setError] = useState("");
  const worker = useRef<Worker | null>(null);
  const [running, setRunning] = useState(false);
  useEffect(() => () => worker.current?.terminate(), []);
  function stop() {
    worker.current?.terminate();
    worker.current = null;
    setRunning(false);
  }
  function run(optimizing = false) {
    if (optimizing) {
      setOptimized(null);
      setOptimizationError("");
    } else {
      setResult(null);
      setError("");
      setRan(false);
    }
    const reportError = optimizing ? setOptimizationError : setError;
    try {
      const task = new Worker(new URL("./historicalBacktest.worker.ts", import.meta.url), { type: "module" });
      worker.current = task;
      setRunning(true);
      task.onmessage = (
        event: MessageEvent<{ result?: Evaluation | null; optimized?: Optimization | null; error?: string }>,
      ) => {
        if (optimizing) {
          setOptimized(event.data.optimized ?? null);
        } else {
          setResult(event.data.result ?? null);
          setRan(true);
        }
        reportError(event.data.error ?? "");
        stop();
      };
      task.onerror = (event) => {
        reportError(event.message || "Historical evaluation worker failed.");
        stop();
      };
      task.postMessage({ teams, history: normalizedHistory ?? {}, optimizing });
    } catch (e) {
      reportError(e instanceof Error ? e.message : String(e));
      stop();
    }
  }
  const number = (n: number | null | undefined) => (n == null ? "—" : n.toFixed(3));
  return (
    <section className="apa-card apa-strategy-analysis">
      <h2>Historical prediction validation</h2>
      {coverage && (
        <>
          <p>
            Normalized database matches: {coverage.stored || 0} · Eligible: {coverage.eligible || 0} · Excluded:{" "}
            {coverage.excluded || 0}
          </p>
          <details>
            <summary>Dataset exclusions</summary>
            {Object.entries(coverage)
              .filter(([key]) => !["stored", "eligible", "excluded"].includes(key))
              .map(([key, count]) => (
                <p key={key}>
                  {key.replaceAll("_", " ")}: {count}
                </p>
              ))}
          </details>
        </>
      )}
      <p className="apa-muted">
        Evaluate imported player histories using only earlier matches. The last approximately 20% of distinct match
        dates form the test period. No production settings change.
      </p>
      <button type="button" className="apa-secondary" disabled={running} onClick={() => run()}>
        {running ? "Running historical backtest…" : "Run historical backtest"}
      </button>{" "}
      {running && (
        <>
          <p role="status">Evaluating historical matches in the background. This may take several minutes.</p>
          <button type="button" className="apa-secondary" onClick={stop}>
            Cancel backtest
          </button>
        </>
      )}
      <button type="button" className="apa-secondary" disabled={running} onClick={optimize}>
        Optimize model
      </button>
      {optimizationError && <p role="alert">{optimizationError}</p>}
      {optimized && <OptimizationResults optimized={optimized} number={number} />}
      {error && <p role="alert">{error}</p>}
      {ran && !result && !error && <p>Not enough dated historical evidence.</p>}
      {result && <BacktestEvaluationResults coverage={coverage} result={result} number={number} />}
      <FreshHoldout
        dataset={dataset}
        candidate={optimized?.ranked[0]}
        teams={teams}
        normalizedHistory={normalizedHistory}
      />
    </section>
  );
}

function OptimizationRanking({
  optimized,
  number,
}: {
  optimized: Optimization;
  number: (n: number | null | undefined) => string;
}) {
  return (
    <div className="apa-projection-scroll">
      <table className="apa-ranking-table">
        <thead>
          <tr>
            <th>Rank</th>
            <th>Prior</th>
            <th>Half-life</th>
            <th>Distance</th>
            <th>Opponent</th>
            <th>Validation score loss</th>
            <th>Test score loss</th>
          </tr>
        </thead>
        <tbody>
          {optimized.ranked.map(({ model, validation, test }, i) => (
            <tr key={model.name}>
              <td>{i + 1}</td>
              <td>{model.priorWeight}</td>
              <td>{model.halfLifeDays ?? "Unlimited"}</td>
              <td>{model.skillDistanceDecay ?? "Flat"}</td>
              <td>{model.opponentWeight}</td>
              <td>{number(validation.scoreLogLoss)}</td>
              <td>{number(test.scoreLogLoss)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function BacktestPeriodResults({
  period,
  result,
  number,
}: {
  period: "validation" | "test";
  result: Evaluation;
  number: (n: number | null | undefined) => string;
}) {
  return (
    <div>
      <h3>
        {period === "validation" ? "Validation" : "Held-out test"} · {result.models[0][period].count} matches
      </h3>
      <div className="apa-projection-scroll">
        <table className="apa-ranking-table">
          <thead>
            <tr>
              <th>Model</th>
              <th>Brier</th>
              <th>Log loss</th>
              <th>Score log loss</th>
              <th>Points MAE</th>
              <th>Exact score</th>
            </tr>
          </thead>
          <tbody>
            {result.models.map(({ model, [period]: m }) => (
              <tr key={model.name}>
                <td>{model.name === "current" ? "legacy one-sided" : model.name}</td>
                <td>{number(m.brier)}</td>
                <td>{number(m.logLoss)}</td>
                <td>{number(m.scoreLogLoss)}</td>
                <td>{number(m.pointsMAE)}</td>
                <td>{m.exactScoreAccuracy == null ? "—" : (100 * m.exactScoreAccuracy).toFixed(1) + "%"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function improvementLabel(best: number, current: number) {
  return ` · Improvement: ${(100 * (1 - best / current)).toFixed(2)}%`;
}

function BacktestEvaluationResults({
  coverage,
  result,
  number,
}: {
  coverage: DatasetCoverage | undefined;
  result: Evaluation;
  number: (n: number | null | undefined) => string;
}) {
  return (
    <>
      {coverage && (
        <p>
          Evaluated unique matches: {result.models[0].validation.count + result.models[0].test.count} · Eligible but not
          evaluated: {(coverage.eligible || 0) - result.models[0].validation.count - result.models[0].test.count}.
          Duplicate player perspectives are not missing matches.
        </p>
      )}
      <p>
        Test cutoff: {new Date(result.splitAt).toLocaleDateString()} · {result.skipped} observations skipped ·{" "}
        {result.playerHistories} player histories.
      </p>
      <details>
        <summary>Excluded observations</summary>
        <dl>
          {Object.entries(result.exclusions).map(([reason, count]) => (
            <div key={reason}>
              <dt>
                {
                  {
                    missingPosition: "Missing official position",
                    invalidDate: "Invalid date",
                    invalidScore: "Invalid score",
                    invalidSkill: "Invalid skill",
                    duplicate: "Duplicate position",
                  }[reason as keyof Evaluation["exclusions"]]
                }
              </dt>
              <dd>{count}</dd>
            </div>
          ))}
        </dl>
      </details>
      {(["validation", "test"] as const).map((period) => (
        <BacktestPeriodResults key={period} period={period} result={result} number={number} />
      ))}
      <CalibrationChart models={result.models} />
      <p className="apa-muted">
        Lower errors are better. Choose candidate settings using validation only; test results are for confirmation.
        Imported coverage may be incomplete.
      </p>
    </>
  );
}

function OptimizationResults({
  optimized,
  number,
}: {
  optimized: Optimization;
  number: (n: number | null | undefined) => string;
}) {
  return (
    <>
      <h3>Validation-ranked configurations</h3>
      <p>
        {optimized.evaluated} candidates evaluated · bounded coordinate search. Existing test period is exploratory, not
        fresh confirmation.
      </p>
      <p>
        Legacy one-sided score log loss: {number(optimized.current?.validation.scoreLogLoss)} · Best:{" "}
        {number(optimized.ranked[0].validation.scoreLogLoss)}
        {optimized.current &&
          optimized.current.validation.scoreLogLoss != null &&
          optimized.current.validation.scoreLogLoss > 0 &&
          improvementLabel(optimized.ranked[0].validation.scoreLogLoss, optimized.current.validation.scoreLogLoss)}
      </p>
      <OptimizationRanking optimized={optimized} number={number} />
      <UncertaintyPanel
        reference={optimized.current}
        candidate={optimized.ranked[0]}
        description="Best validation candidate versus legacy one-sided model."
      />
      <CalibrationChart models={[optimized.current, ...optimized.ranked].filter((m) => m != null)} />
    </>
  );
}
