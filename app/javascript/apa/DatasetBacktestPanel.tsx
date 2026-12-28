import type { Evaluation } from "../types/apaAnalytics.ts";
import type { EvidenceMap } from "../types/apa.ts";
import { useState } from "react";
import { evaluateSnapshot } from "./backtestEvidence";
import UncertaintyPanel from "./UncertaintyPanel";

const configurations = [
  { name: "current", halfLifeDays: 365 },
  { name: "two-sided", halfLifeDays: 365, twoSided: true },
];
export default function DatasetBacktestPanel({ broad, focused }: { broad?: EvidenceMap; focused?: EvidenceMap }) {
  const [result, setResult] = useState<{ b: Evaluation; f: Evaluation } | null>(null);
  const [error, setError] = useState("");
  function run() {
    try {
      const f = evaluateSnapshot([], focused ?? {}, configurations);
      if (!f) {
        throw new Error("Not enough focused historical dates.");
      }
      const ids = new Set([...f.models[0].validation.losses, ...f.models[0].test.losses].map((row) => row.id));
      const b = evaluateSnapshot([], broad ?? {}, configurations, f.splitAt, ids);
      if (
        !b ||
        (["validation", "test"] as const).some((period) => {
          const expected = new Set(f.models[0][period].losses.map((row) => row.id));
          const actual = b.models[0][period].losses;
          return actual.length !== expected.size || actual.some((row) => !expected.has(row.id));
        })
      ) {
        throw new Error("Evaluation cohorts do not match.");
      }
      setResult({ b, f });
      setError("");
    } catch (e) {
      setResult(null);
      setError(e instanceof Error ? e.message : String(e));
    }
  }
  const fmt = (n: number | null) => (n == null ? "—" : Number(n.toFixed(3)).toFixed(3));
  return (
    <section className="apa-card apa-strategy-analysis">
      <h2>Matched dataset backtest</h2>
      <p className="apa-muted">
        Evaluate the same focused matches with the same date cutoff, using either broad or focused earlier histories.
        Model settings are held constant.
      </p>
      <button type="button" className="apa-secondary" disabled={!broad || !focused} onClick={run}>
        Compare datasets
      </button>
      {error && <p role="alert">{error}</p>}
      {result && (
        <>
          <p>Shared test cutoff: {new Date(result.f.splitAt).toLocaleDateString()}</p>
          {(["validation", "test"] as const).map((period) => (
            <div key={period}>
              <h3>
                {period === "validation" ? "Validation" : "Held-out test"} · {result.f.models[0][period].count} shared
                matches
              </h3>
              <div className="apa-projection-scroll">
                <table className="apa-ranking-table">
                  <thead>
                    <tr>
                      <th>Model</th>
                      <th>Broad score loss</th>
                      <th>Focused score loss</th>
                      <th>Broad − focused</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.f.models.map((m, i) => (
                      <tr key={m.model.name}>
                        <td>{m.model.name}</td>
                        <td>{fmt(result.b.models[i][period].scoreLogLoss)}</td>
                        <td>{fmt(m[period].scoreLogLoss)}</td>
                        <td>
                          {m[period].count
                            ? Number(
                                (
                                  (result.b.models[i][period].scoreLogLoss ?? 0) - (m[period].scoreLogLoss ?? 0)
                                ).toFixed(4),
                              ).toFixed(4)
                            : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
          <UncertaintyPanel
            title="Current model · dataset uncertainty"
            description="Broad versus focused evidence."
            reference={result.b.models[1]}
            candidate={result.f.models[1]}
          />
          <UncertaintyPanel
            title="Two-sided model · dataset uncertainty"
            description="Broad versus focused evidence."
            reference={result.b.models[2]}
            candidate={result.f.models[2]}
          />
          <p className="apa-muted">
            Positive differences favor focused evidence. This is retrospective, exploratory evaluation; no production
            model changes.
          </p>
        </>
      )}
    </section>
  );
}
