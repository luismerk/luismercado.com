import type { LineupPlayer } from "../types/apa.ts";
import type { PredictionMatrix } from "./lineupProjection.ts";
import type { CompletedPair, LiveOutlook } from "./liveMatchStrategy.ts";
import { predictionEvidence } from "./predictionEvidence";
import { formatProjectedScore } from "./lineupProjection";
import { skillLabel } from "./lineupCombinations";

function outlookTitle(completed: number, averageMargin: number, bestMargin: number) {
  if (completed === 5) {
    return "Final result";
  }
  if (averageMargin > 1e-9) {
    return "Favored on average";
  }
  return bestMargin > 1e-9 ? "Comeback opportunity" : "No favorable projected pairing";
}

export function CurrentMatchOutlook({
  completed,
  outlook,
  players,
  opponents,
}: {
  completed: CompletedPair[];
  outlook: LiveOutlook;
  players: LineupPlayer[];
  opponents: LineupPlayer[];
}) {
  if (!outlook.best) {
    return null;
  }
  return (
    <div className="apa-player-suggestion">
      <h3>{outlookTitle(completed.length, outlook.margin, outlook.best.margin)}</h3>
      <div className="apa-strategy-metrics">
        <div>
          <strong>
            {formatProjectedScore(outlook.mostLikelyScores, outlook.expectedPoints, outlook.expectedOpponentPoints)}
          </strong>
          <span>Projected final</span>
        </div>
        <div>
          <strong>
            {formatProjectedScore(
              outlook.best.mostLikelyScores,
              outlook.best.expectedPoints,
              outlook.best.expectedOpponentPoints,
            )}
          </strong>
          <span>Best-case projection</span>
        </div>
        <div>
          <strong>
            {outlook.favored}/{outlook.count}
          </strong>
          <span>Positive expected-margin scenarios</span>
        </div>
      </div>
      {outlook.best.pairs.length > 0 && (
        <details>
          <summary>Best remaining pairings</summary>
          <ul className="apa-player-options">
            {outlook.best.pairs.map((pair) => (
              <li key={pair.playerId}>
                {players.find((p) => p.id === pair.playerId)?.name} vs.{" "}
                {opponents.find((p) => p.id === pair.opponentId)?.name}
              </li>
            ))}
          </ul>
        </details>
      )}
      <p className="apa-muted">
        Most likely integer scores with expected scores in parentheses, across equally weighted legal pairings. Scenario
        counts are not win probabilities. Opponent attendance and decisions unknown.
      </p>
    </div>
  );
}

export function FirstPutUpRecommendation({
  firstOptions,
  predictions,
  playerId,
  setPlayerId,
  setOpponentId,
}: {
  firstOptions: {
    player: LineupPlayer;
    counters: { opponent: LineupPlayer | undefined; margin: number; best: number; count: number }[];
    worst: { opponent: LineupPlayer | undefined; margin: number; best: number; count: number };
    average: number;
    upside: number;
    completions: number;
  }[];
  predictions: PredictionMatrix;
  playerId: string;
  setPlayerId: import("react").Dispatch<import("react").SetStateAction<string>>;
  setOpponentId: import("react").Dispatch<import("react").SetStateAction<string>>;
}) {
  return (
    <section className="apa-player-suggestion">
      <h3>Recommended first put-up</h3>
      <p className="apa-muted">
        Ranked by worst counter’s average projected final margin, then average across counters and best scenario.
        Remaining legal pairings are equally weighted within each counter; this is not sequential minimax. Unknown
        attendance and missing evidence limit predictions.
      </p>
      {firstOptions.length ? (
        <ul className="apa-player-options">
          {firstOptions.map((option, i) => (
            <li key={option.player.id}>
              <div>
                <strong>
                  {i + 1}. {option.player.name} · SL {skillLabel(option.player)}
                </strong>
                <small>
                  Strongest counter: {option.worst.opponent?.name} · {option.completions} legal lineups
                </small>
                <small>
                  {predictionEvidence(predictions.get(option.player.id)?.get(option.worst.opponent?.id ?? ""))}
                </small>
                <small>
                  Average margin {option.average.toFixed(2)} · Upside {option.upside.toFixed(2)}
                </small>
              </div>
              <strong>
                {option.worst.margin >= 0 ? "+" : ""}
                {option.worst.margin.toFixed(2)}
              </strong>
              <button
                type="button"
                className="apa-secondary"
                aria-pressed={playerId === String(option.player.id)}
                onClick={() => {
                  setPlayerId(String(option.player.id));
                  setOpponentId("");
                }}
              >
                Put up {option.player.name}
              </button>
              <details>
                <summary>All legal counters</summary>
                <ul>
                  {option.counters.map((counter) => (
                    <li key={counter.opponent?.id}>
                      {counter.opponent?.name} · Average margin {counter.margin.toFixed(2)} · {counter.count} scenarios
                      · {predictionEvidence(predictions.get(option.player.id)?.get(counter.opponent?.id ?? ""))}
                    </li>
                  ))}
                </ul>
              </details>
            </li>
          ))}
        </ul>
      ) : (
        <p>No legal first put-up remains.</p>
      )}
    </section>
  );
}

export function CounterRecommendations({
  displayedOptions,
  putUp,
  playerId,
  setPlayerId,
}: {
  displayedOptions: ({
    outlook: LiveOutlook | null;
    player: LineupPlayer;
    prediction: import("./lineupProjection.ts").ProjectionPrediction | null | undefined;
    completions: number;
  } & { outlook: LiveOutlook & { best: NonNullable<LiveOutlook["best"]> } })[];
  putUp: string;
  playerId: string;
  setPlayerId: import("react").Dispatch<import("react").SetStateAction<string>>;
}) {
  return (
    <ul className="apa-player-options">
      {displayedOptions.map(({ player, prediction, completions, outlook }) => (
        <li key={player.id}>
          {putUp === "opponent" && (
            <label>
              <input
                type="radio"
                name="live-response"
                checked={String(player.id) === playerId}
                onChange={() => setPlayerId(String(player.id))}
              />
            </label>
          )}
          <div>
            <strong>
              {player.name} · SL {skillLabel(player)}
            </strong>
            <small>
              {completions} legal full lineups · {predictionEvidence(prediction)}
            </small>
          </div>
          <strong>
            {formatProjectedScore(outlook.mostLikelyScores, outlook.expectedPoints, outlook.expectedOpponentPoints)}
          </strong>
        </li>
      ))}
    </ul>
  );
}
