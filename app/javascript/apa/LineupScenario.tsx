import { useState } from "react";
import type { PlayerId, LineupPlayer, ScoreOutcome } from "../types/apa.ts";
import type { Lineup } from "./lineupCombinations.ts";
import { evidenceSensitivity, pairingSensitivity } from "./pairingSensitivity";
import { predictionEvidence } from "./predictionEvidence";
import { skillLabel } from "./lineupCombinations";
import { formatProjectedScore, conditionalScorePath, neutral, matchupSummary } from "./lineupProjection";
import type { ProjectedLineup, PredictionMatrix, ProjectionPrediction, OptimalPairing } from "./lineupProjection.ts";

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
  recommendedPairing,
}: ScenarioContext & { lineup: ProjectedLineup<Lineup<PlayerId>>; recommendedPairing?: OptimalPairing }) {
  const [scenario, setScenario] = useState(recommendedPairing ? "recommended" : "representative");
  const pairings = {
    recommended: recommendedPairing,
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
          {recommendedPairing && <option value="recommended">Recommended pairing (selected strategy)</option>}
          <option value="representative">Representative pairing</option>
          <option value="best">Best expected margin</option>
          <option value="worst">Worst expected margin</option>
        </select>
      </label>
      <p className="apa-muted">
        Scenario score: {formatProjectedScore(pairing.mostLikelyScores)} · Win{" "}
        {(pairing.winProbability * 100).toFixed(1)}% · Exact score {(pairing.mostLikelyProbability * 100).toFixed(1)}%
        {pairing.mostLikelyScores.length > 1 ? " each" : ""}
      </p>
      <ScenarioBreakdown
        lineup={lineup}
        pairing={pairing}
        playerById={playerById}
        opponents={opponents}
        predictions={predictions}
      />
      <p className="apa-muted">
        Representative pairing is closest to aggregate expected points. Best and worst refer to expected margin.
        Pairings are hypothetical, not match order.
      </p>
    </div>
  );
}

export function ScenarioBreakdown({
  lineup,
  pairing,
  playerById,
  opponents,
  predictions,
}: ScenarioContext & {
  lineup: ProjectedLineup<Lineup<PlayerId>>;
  pairing: NonNullable<ProjectedLineup<Lineup<PlayerId>>["projection"]["bestPairing"]>;
}) {
  const evidence = lineup.player_ids.map((id, index) => predictions.get(id)?.get(pairing.opponentIds[index]));
  const supported = evidence.filter((p) => (p?.scoreDistribution?.sampleSize ?? 0) > 0).length;
  const sameLevel = evidence.filter((p) => (p?.scoreDistribution?.sameLevelSampleSize ?? 0) > 0).length;
  const distributions = lineup.player_ids.map(
    (id, index) => predictions.get(id)?.get(pairing.opponentIds[index])?.scoreDistribution?.outcomes ?? neutral,
  );
  const path = conditionalScorePath(distributions, pairing.mostLikelyScore);
  if (!path) {
    return <p className="apa-muted">Individual score path unavailable.</p>;
  }
  return (
    <div className="apa-lineup-scenario">
      <p className="apa-muted">
        Historical evidence: {supported}/{lineup.player_ids.length} matchups · Same-SL evidence: {sameLevel}/
        {lineup.player_ids.length} · Prior only: {lineup.player_ids.length - supported}. These are evidence counts, not
        calibrated confidence levels.
      </p>
      <PairingSensitivity predictions={evidence} />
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
            <ScenarioMatch key={id} player={player} opponent={opponent} prediction={prediction} outcome={path[index]} />
          ) : null;
        })}
      </div>
      <p className="apa-muted">
        Total: {pairing.mostLikelyScore.join(" – ")} · One most probable outcome path conditional on this team score.
        Bubble colors show scenario outcomes; win percentages are individual estimates.
      </p>
    </div>
  );
}

function PairingSensitivity({ predictions }: { predictions: readonly (ProjectionPrediction | null | undefined)[] }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <details onToggle={(event) => setExpanded(event.currentTarget.open)}>
      <summary>Prior strength sensitivity</summary>
      {expanded && (
        <>
          <p className="apa-muted">
            Same players and pairings, varying only the prior weight. This is an assumption check, not a confidence
            interval or a new lineup ranking.
          </p>
          <ul>
            {([0.5, 1, 2] as const).map((factor) => {
              const result = pairingSensitivity(predictions, factor);
              return (
                <li key={factor}>
                  {factor === 1 ? "Current prior" : factor === 0.5 ? "Half prior weight" : "Double prior weight"}:{" "}
                  {result
                    ? `${formatProjectedScore(result.mostLikelyScores)} · ${(result.winProbability * 100).toFixed(1)}% win`
                    : "Unavailable"}
                </li>
              );
            })}
          </ul>
          <EvidenceSensitivity predictions={predictions} />
        </>
      )}
    </details>
  );
}

function EvidenceSensitivity({ predictions }: { predictions: readonly (ProjectionPrediction | null | undefined)[] }) {
  return (
    <>
      <p className="apa-muted">Historical evidence sensitivity · Population prior held fixed.</p>
      {(["recency", "opponent"] as const).map((mode) => (
        <div key={mode}>
          <strong>{mode === "recency" ? "Historical half-life" : "Opponent evidence weight"}</strong>
          <ul>
            {[0.5, 1, 2].map((factor) => {
              const result = evidenceSensitivity(predictions, mode, factor);
              return (
                <li key={factor}>
                  {factor}× current:{" "}
                  {result
                    ? `${formatProjectedScore(result.mostLikelyScores)} · ${(result.winProbability * 100).toFixed(1)}% win`
                    : "Unavailable"}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </>
  );
}

function ScenarioMatch({
  player,
  opponent,
  prediction,
  outcome,
}: {
  player: LineupPlayer;
  opponent: LineupPlayer;
  prediction: ProjectionPrediction | null | undefined;
  outcome: ScoreOutcome;
}) {
  const { winProbability } = matchupSummary(prediction);
  const own = outcome.points > outcome.opponentPoints ? "W" : "L";
  const other = own === "W" ? "L" : "W";
  return (
    <div className="apa-individual-match-grid">
      <ScenarioPlayer player={player} result={own} probability={winProbability} />
      <div className="apa-individual-score">
        <strong>
          {outcome.points} – {outcome.opponentPoints}
        </strong>
        <small>{scenarioEvidence(prediction)}</small>
        <small>{predictionEvidence(prediction)}</small>
      </div>
      <ScenarioPlayer player={opponent} result={other} probability={1 - winProbability} />
    </div>
  );
}

function scenarioEvidence(prediction: ProjectionPrediction | null | undefined) {
  const d = prediction?.scoreDistribution;
  if (!d?.sampleSize) return "Prior estimate";
  if (!d.ownSampleSize) return "Opponent-only history";
  return d.opponentSampleSize ? "Own + opponent history" : "Own history";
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
