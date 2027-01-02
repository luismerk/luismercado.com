import { useState } from "react";
import type { PlayerId, LineupPlayer } from "../types/apa";
import type { Lineup } from "./lineupCombinations";
import type { ProjectedLineup, PredictionMatrix } from "./lineupProjection";
import { evidenceSensitivity, pairingSensitivity } from "./pairingSensitivity";

type Candidate = ProjectedLineup<Lineup<PlayerId>>;

const assumptions = [
  { label: "Current", mode: "prior", factor: 1 },
  { label: "Half prior", mode: "prior", factor: 0.5 },
  { label: "Double prior", mode: "prior", factor: 2 },
  { label: "Shorter half-life", mode: "recency", factor: 0.5 },
  { label: "Longer half-life", mode: "recency", factor: 2 },
  { label: "Half opponent weight", mode: "opponent", factor: 0.5 },
  { label: "Double opponent weight", mode: "opponent", factor: 2 },
] as const;

export function compareFixedPairings(candidates: Candidate[], predictions: PredictionMatrix) {
  return assumptions.map(({ label, mode, factor }) => {
    const results = candidates.map((candidate, index) => {
      const pairing = candidate.projection.optimalPairing;
      const evidence = candidate.player_ids.map((id, i) => predictions.get(id)?.get(pairing?.opponentIds[i] ?? -1));
      const result =
        mode === "prior" ? pairingSensitivity(evidence, factor) : evidenceSensitivity(evidence, mode, factor);
      return { index, probability: pairing && result ? result.winProbability : null };
    });
    const available = results.filter((result) => result.probability !== null);
    const best = Math.max(...available.map((result) => result.probability!));
    const leaders = available.filter((result) => best - result.probability! < 1e-10).map((result) => result.index);
    return {
      label,
      leaders,
      best,
      complete: available.length === candidates.length,
      recommended: results[0]?.probability,
    };
  });
}

export function LineupStability({
  candidates,
  predictions,
  playerById,
}: {
  candidates: Candidate[];
  predictions: PredictionMatrix;
  playerById: Map<PlayerId, LineupPlayer>;
}) {
  const [expanded, setExpanded] = useState(false);
  if (candidates.length < 2) return null;
  const results = expanded ? compareFixedPairings(candidates, predictions) : [];
  return (
    <details className="apa-sensitivity" onToggle={(event) => setExpanded(event.currentTarget.open)}>
      <summary>Lineup stability · fixed pairing win probability</summary>
      <div className="apa-sensitivity-content">
        <p className="apa-muted">
          Compare fixed candidate pairings by win probability. This does not optimize new pairings, change the selected
          strategy or measure prediction accuracy.
        </p>
        <div className="apa-stability-grid">
          {results.map((result) => (
            <StabilityCard key={result.label} result={result} candidates={candidates} playerById={playerById} />
          ))}
        </div>
      </div>
    </details>
  );
}

function StabilityCard({
  result,
  candidates,
  playerById,
}: {
  result: ReturnType<typeof compareFixedPairings>[number];
  candidates: Candidate[];
  playerById: Map<PlayerId, LineupPlayer>;
}) {
  const leads = result.leaders.includes(0);
  const recommended = (result.recommended ?? 0) * 100;
  const best = result.best * 100;
  return (
    <section className="apa-stability-card" data-current={result.label === "Current"}>
      <h3>{result.label}</h3>
      {!result.complete ? (
        <p>Comparison unavailable</p>
      ) : (
        <>
          <div className="apa-stability-status" data-leads={leads}>
            {leads ? "Recommended lineup leads or ties" : "Alternative lineup leads"}
          </div>
          <div className="apa-stability-metrics">
            <div>
              <small>Recommended win</small>
              <strong>{recommended.toFixed(1)}%</strong>
            </div>
            <div>
              <small>Leading lineup</small>
              <strong>{best.toFixed(1)}%</strong>
              <span className="apa-muted">+{Math.max(0, best - recommended).toFixed(1)} pp</span>
            </div>
          </div>
          <div className="apa-stability-rosters">
            {result.leaders.map((index) => (
              <p key={index}>
                #{index + 1}: {candidates[index].player_ids.map((id) => playerById.get(id)?.name ?? id).join(", ")}
              </p>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
