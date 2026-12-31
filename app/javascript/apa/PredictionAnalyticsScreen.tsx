import type { PredictionDataset } from "../types/apaAnalytics.ts";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import "./compactProjections.css";
import ProspectiveForecastPanel from "./ProspectiveForecastPanel";
import BacktestPanel from "./BacktestPanel";
import PlayerEvidencePanel from "./PlayerEvidencePanel";
import DatasetCoveragePanel from "./DatasetCoveragePanel";
import DatasetBacktestPanel from "./DatasetBacktestPanel";
import TeamPredictionReplayPanel from "./TeamPredictionReplayPanel";

export default function PredictionAnalyticsScreen() {
  const [snapshot, setSnapshot] = useState<PredictionDataset | null>(null);
  const [error, setError] = useState("");
  const [dataset, setDataset] = useState("focused");
  useEffect(() => {
    const abort = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/prediction-dataset", {
          credentials: "same-origin",
          cache: "no-store",
          signal: abort.signal,
          headers: { Accept: "application/json" },
        });
        if (response.status === 401) {
          throw new Error("Your session expired. Sign in again.");
        }
        const data: PredictionDataset = await response.json();
        if (!response.ok) {
          throw new Error(data.error || "Unable to load historical evidence.");
        }
        if (!abort.signal.aborted) {
          setSnapshot(data);
        }
      } catch (e) {
        if (!abort.signal.aborted) {
          setError(e instanceof Error ? e.message : String(e));
        }
      }
    }
    load();
    return () => abort.abort();
  }, []);
  return (
    <>
      <header className="apa-lineup-heading">
        <span className="apa-home-eyebrow">Administration / Model evaluation</span>
        <h1>Prediction Analytics</h1>
        <p className="apa-muted">Measure historical prediction accuracy before changing the production model.</p>
        <Link to="/lineups">Back to lineup planner</Link>
      </header>
      {error && (
        <p className="apa-error" role="alert">
          {error}
        </p>
      )}
      {!snapshot && !error && <p>Loading historical evidence…</p>}
      {snapshot?.prospective_forecasts && <ProspectiveForecastPanel report={snapshot.prospective_forecasts} />}
      {snapshot && <DatasetCoveragePanel broad={snapshot.coverage} focused={snapshot.focused_coverage} />}
      {snapshot && (
        <details className="apa-card">
          <summary>Player evidence coverage</summary>
          <PlayerEvidencePanel
            history={snapshot.history_evidence}
            roster={snapshot.roster}
            storedPlayers={snapshot.stored_players}
          />
        </details>
      )}
      {snapshot && (
        <>
          <section className="apa-card">
            <label htmlFor="prediction-dataset">Model evaluation dataset</label>
            <select id="prediction-dataset" value={dataset} onChange={(event) => setDataset(event.target.value)}>
              <option value="focused">Division-focused (recommended)</option>
              <option value="broad">Broad historical evidence</option>
            </select>
            <p className="apa-muted">
              Backtests and optimization use the selected dataset. Production predictions are unchanged.
            </p>
          </section>
          <TeamPredictionReplayPanel
            key={"team-replay-" + dataset}
            history={dataset === "focused" ? snapshot.focused_history_evidence : snapshot.history_evidence}
          />
          <BacktestPanel
            key={dataset}
            dataset={dataset}
            teams={[]}
            normalizedHistory={dataset === "focused" ? snapshot.focused_history_evidence : snapshot.history_evidence}
            coverage={dataset === "focused" ? snapshot.focused_coverage : snapshot.coverage}
          />
        </>
      )}
      {snapshot && (
        <details className="apa-card">
          <summary>Dataset comparison</summary>
          <DatasetBacktestPanel broad={snapshot.history_evidence} focused={snapshot.focused_history_evidence} />
        </details>
      )}
    </>
  );
}
