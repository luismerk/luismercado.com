import type { Optimization } from "../types/apaAnalytics.ts";
import type { EvaluatedModel, PeriodMetrics } from "../types/apaAnalytics.ts";
import type { SnapshotTeam, EvidenceMap } from "../types/apa.ts";
import type { ModelConfiguration } from "./matchupBacktest.ts";
import { useState } from "react";
import { evaluateSnapshot } from "./backtestEvidence";
import { pairedBootstrap } from "./pairedBootstrap";
const storageKey = "apa-prediction-frozen-candidate-v1";
export default function FreshHoldout({
  candidate,
  teams,
  normalizedHistory,
  dataset = "broad",
}: {
  candidate?: EvaluatedModel;
  teams: readonly SnapshotTeam[];
  normalizedHistory?: EvidenceMap;
  dataset?: string;
}) {
  const key = dataset === "broad" ? storageKey : storageKey + "-focused";
  const [frozen, setFrozen] = useState<{ cutoff: number; model: ModelConfiguration } | null>(() => {
    try {
      return JSON.parse(localStorage.getItem(key) ?? "null") || null;
    } catch {
      return null;
    }
  });
  const [result, setResult] = useState<{
    current: PeriodMetrics;
    selected: PeriodMetrics;
    interval: ReturnType<typeof pairedBootstrap>;
  } | null>(null);
  const [error, setError] = useState("");
  function freeze() {
    if (!candidate || frozen) {
      return;
    }
    const { priorWeight, halfLifeDays, skillDistanceDecay, opponentWeight } = candidate.model;
    const next = {
      cutoff: Date.now(),
      model: {
        name: "frozen candidate",
        twoSided: true,
        priorWeight,
        halfLifeDays,
        skillDistanceDecay,
        opponentWeight,
      },
    };
    try {
      localStorage.setItem(key, JSON.stringify(next));
      setFrozen(next);
      setError("");
    } catch (e) {
      setError("Unable to persist frozen candidate: " + (e instanceof Error ? e.message : String(e)));
    }
  }
  function evaluate() {
    if (!frozen) {
      return;
    }
    try {
      const r = evaluateSnapshot(
        teams,
        normalizedHistory ?? {},
        [{ name: "current", halfLifeDays: 365 }, frozen.model],
        frozen.cutoff + 1,
      );
      const current = r?.models.find((m) => m.model.name === "current")?.test;
      const selected = r?.models.find((m) => m.model.name === "frozen candidate")?.test;
      setResult(
        current && selected ? { current, selected, interval: pairedBootstrap(current.losses, selected.losses) } : null,
      );
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }
  const fmt = (n: number | null) => (n == null ? "—" : n.toFixed(4));
  return (
    <HoldoutResults
      frozen={frozen}
      candidate={candidate}
      freeze={freeze}
      evaluate={evaluate}
      error={error}
      result={result}
      fmt={fmt}
    />
  );
}

function HoldoutResults({
  frozen,
  candidate,
  freeze,
  evaluate,
  error,
  result,
  fmt,
}: {
  frozen: { cutoff: number; model: ModelConfiguration } | null;
  candidate: NonNullable<Optimization["ranked"][number]>;
  freeze: () => void;
  evaluate: () => void;
  error: string;
  result: { current: PeriodMetrics; selected: PeriodMetrics; interval: ReturnType<typeof pairedBootstrap> } | null;
  fmt: (n: number | null) => string;
}) {
  return (
    <section>
      <h3>Prospective model evaluation</h3>
      <p className="apa-muted">
        Freeze a validation-selected candidate before collecting future results. Only matches starting after the freeze
        count. The lock is specific to the selected dataset and stored in this browser, not on the server; clearing
        browser storage removes it. Predictions use only earlier match history.
      </p>
      {!frozen ? (
        <button type="button" className="apa-secondary" disabled={!candidate} onClick={freeze}>
          Freeze optimized candidate
        </button>
      ) : (
        <>
          <p>
            Frozen {new Date(frozen.cutoff).toLocaleString()} · Prior {frozen.model.priorWeight} · Half-life{" "}
            {frozen.model.halfLifeDays ?? "Unlimited"} · Distance {frozen.model.skillDistanceDecay ?? "Flat"} · Opponent{" "}
            {frozen.model.opponentWeight}
          </p>
          <button type="button" className="apa-secondary" onClick={evaluate}>
            Evaluate new matches
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      {result && (
        <>
          <p>{result.selected.count} prospective individual matches.</p>
          <p>
            Current score loss: {fmt(result.current.scoreLogLoss)} · Frozen candidate:{" "}
            {fmt(result.selected.scoreLogLoss)}
          </p>
          <p>
            {result.interval
              ? `Paired improvement: ${fmt(result.interval.difference)} · 95% interval: ${fmt(result.interval.lower)} to ${fmt(result.interval.upper)} · ${result.interval.clusters} team matches`
              : "Insufficient team matches for a confidence interval."}
          </p>
          <p className="apa-muted">
            Repeated interim evaluations are descriptive, not a prespecified confirmatory test. No automatic production
            promotion.
          </p>
        </>
      )}
    </section>
  );
}
