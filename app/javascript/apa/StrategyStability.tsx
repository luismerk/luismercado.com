import { useState } from "react";
import { formatProjectedScore } from "./lineupProjection";
import { rerankScenario } from "./strategySensitivity";
import type { LineupPlayer, PlayerId } from "../types/apa";

type Inputs = Omit<Parameters<typeof rerankScenario>[0], "assumption">;
const scenarios = [
  { label: "Current", mode: "prior", factor: 1 },
  { label: "Half prior", mode: "prior", factor: 0.5 },
  { label: "Double prior", mode: "prior", factor: 2 },
  { label: "Shorter half-life", mode: "recency", factor: 0.5 },
  { label: "Longer half-life", mode: "recency", factor: 2 },
  { label: "Half opponent weight", mode: "opponent", factor: 0.5 },
  { label: "Double opponent weight", mode: "opponent", factor: 2 },
] as const;

export function StrategyStability({ inputs, playerById }: { inputs: Inputs; playerById: Map<PlayerId, LineupPlayer> }) {
  const [selected, setSelected] = useState(0);
  const [result, setResult] = useState<ReturnType<typeof rerankScenario> | undefined>();
  const winner = result?.[0];
  const pairing = winner?.projection.optimalPairing;
  const workload = inputs.lineups.length * inputs.opponentLineups.length * 120;
  return (
    <details className="apa-sensitivity">
      <summary>Strategy-aware lineup reranking</summary>
      <div className="apa-sensitivity-content">
        <p className="apa-muted">
          Reoptimize all legal pairings for one assumption using the selected strategy. Rotation preferences are not
          applied to this standalone comparison.
        </p>
        <label className="apa-live-select">
          Modeling assumption
          <select
            value={selected}
            onChange={(event) => {
              setSelected(Number(event.target.value));
              setResult(undefined);
            }}
          >
            {scenarios.map((scenario, index) => (
              <option key={scenario.label} value={index}>
                {scenario.label}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          disabled={workload > 60000}
          onClick={() => setResult(rerankScenario({ ...inputs, assumption: scenarios[selected] }))}
        >
          Recalculate lineup rankings
        </button>
        {workload > 60000 && <p>Too many pairings for an interactive calculation.</p>}
        {result !== undefined &&
          (winner && pairing ? (
            <section className="apa-stability-card">
              <h3>{scenarios[selected].label} · Leading lineup</h3>
              <p>{winner.player_ids.map((id) => playerById.get(id)?.name ?? id).join(", ")}</p>
              <strong>{formatProjectedScore(pairing.mostLikelyScores)}</strong>
              <p>
                {(pairing.winProbability * 100).toFixed(1)}% win · {result.length} ranked lineups
              </p>
            </section>
          ) : (
            <p role="status">No supported ranking available.</p>
          ))}
      </div>
    </details>
  );
}
