import { useState } from "react";
import type { PlayerId, LineupPlayer } from "../types/apa.ts";
import type { Lineup } from "./lineupCombinations.ts";
import { skillLabel } from "./lineupCombinations";
import { formatProjectedScore, formatMatchupScore, matchupSummary } from "./lineupProjection";
import type { ProjectedLineup, PredictionMatrix, ProjectionPrediction } from "./lineupProjection.ts";

export type ScenarioContext = {
  playerById: Map<PlayerId, LineupPlayer>;
  opponents: (LineupPlayer & { id: number })[];
  predictions: PredictionMatrix;
};

export function LineupScenario({
  lineup,
  playerById,
  opponents,
  predictions,
}: ScenarioContext & { lineup: ProjectedLineup<Lineup<PlayerId>> }) {
  const [scenario, setScenario] = useState("representative");
  const pairings = {
    representative: lineup.projection.representativePairing,
    best: lineup.projection.bestPairing,
    worst: lineup.projection.worstPairing,
  };
  const pairing = pairings[scenario as keyof typeof pairings];
  if (!pairing) {
    return null;
  }
  return (
    <div className="apa-lineup-scenario">
      <label className="apa-live-select">
        Pairing scenario
        <select value={scenario} onChange={(event) => setScenario(event.target.value)}>
          <option value="representative">Representative pairing</option>
          <option value="best">Best expected margin</option>
          <option value="worst">Worst expected margin</option>
        </select>
      </label>
      <p className="apa-muted">
        Scenario score: {formatProjectedScore(pairing.mostLikelyScores, pairing.score, pairing.opponentScore)} · Win{" "}
        {(pairing.winProbability * 100).toFixed(1)}%
      </p>
      <div className="apa-individual-match-grid apa-match-column-labels">
        <span>Our lineup</span>
        <span>Points</span>
        <span>Opponent lineup</span>
      </div>
      <div className="apa-match-card-list">
        {lineup.player_ids.map((id, index) => {
          const player = playerById.get(id);
          const opponent = opponents.find((entry) => entry.id === pairing.opponentIds[index]);
          const prediction = predictions.get(id)?.get(pairing.opponentIds[index]);
          return player && opponent ? (
            <ScenarioMatch key={id} player={player} opponent={opponent} prediction={prediction} />
          ) : null;
        })}
      </div>
      <p className="apa-muted">
        Representative pairing is closest to aggregate expected points. Best and worst refer to expected margin.
        Individual score modes need not sum to the scenario score mode. Pairings are hypothetical, not match order.
      </p>
    </div>
  );
}

function ScenarioMatch({
  player,
  opponent,
  prediction,
}: {
  player: LineupPlayer;
  opponent: LineupPlayer;
  prediction: ProjectionPrediction | null | undefined;
}) {
  const { winProbability, tone } = matchupSummary(prediction);
  const own = tone === "positive" ? "W" : tone === "negative" ? "L" : "";
  const other = own === "W" ? "L" : own === "L" ? "W" : "";
  return (
    <div className="apa-individual-match-grid">
      <ScenarioPlayer player={player} result={own} probability={winProbability} />
      <div className="apa-individual-score">
        <strong>{formatMatchupScore(prediction)}</strong>
        <small>{prediction?.scoreDistribution?.sampleSize ? "Historical evidence" : "Prior estimate"}</small>
      </div>
      <ScenarioPlayer player={opponent} result={other} probability={1 - winProbability} />
    </div>
  );
}

function ScenarioPlayer({
  player,
  result,
  probability,
}: {
  player: LineupPlayer;
  result: string;
  probability: number;
}) {
  return (
    <div className="apa-individual-player" data-result={result}>
      <small>{(probability * 100).toFixed(1)}% win</small>
      <small>SL {skillLabel(player)}</small>
      <span>{player.name}</span>
    </div>
  );
}
