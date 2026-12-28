import type { LineupPlayer, PlayerId } from "../types/apa.ts";
import type { PredictionMatrix } from "./lineupProjection.ts";
import type { CompletedPair, LiveOutlook } from "./liveMatchStrategy.ts";
import { predictionEvidence } from "./predictionEvidence";
import { formatProjectedScore } from "./lineupProjection";
import { skillLabel } from "./lineupCombinations";
import { useMemo, useState } from "react";
import { liveOptions, liveOutlook, firstPutUpOptions } from "./liveMatchStrategy";

function outlookTitle(completed: number, averageMargin: number, bestMargin: number) {
  if (completed === 5) {
    return "Final result";
  }
  if (averageMargin > 1e-9) {
    return "Favored on average";
  }
  return bestMargin > 1e-9 ? "Comeback opportunity" : "No favorable projected pairing";
}
export default function LiveMatchStrategy({
  players,
  opponents,
  unavailable,
  required,
  predictions,
}: {
  players: LineupPlayer[];
  opponents: LineupPlayer[];
  unavailable: PlayerId[];
  required: PlayerId[];
  predictions: PredictionMatrix;
}) {
  const [putUp, setPutUp] = useState("opponent");
  const [completed, setCompleted] = useState<CompletedPair[]>([]);
  const [opponentId, setOpponentId] = useState("");
  const [playerId, setPlayerId] = useState("");
  const [score, setScore] = useState("2:1");
  const played = new Set(completed.map((row) => row.playerId));
  const remaining = opponents.filter((other) => !completed.some((row) => row.opponentId === other.id));
  const opponent = remaining.find((other) => String(other.id) === opponentId);
  const outlook = liveOutlook(players, opponents, unavailable, required, completed, predictions);
  const options = opponent
    ? liveOptions(players, unavailable, required, completed, opponent.id, predictions)
        .map((option) => ({
          ...option,
          outlook: liveOutlook(players, opponents, unavailable, required, completed, predictions, {
            playerId: option.player.id,
            opponentId: opponent.id,
          }),
        }))
        .filter(
          (option): option is typeof option & { outlook: LiveOutlook & { best: NonNullable<LiveOutlook["best"]> } } =>
            Boolean(option.outlook?.best),
        )
        .sort((a, b) => b.outlook.margin - a.outlook.margin || b.outlook.best.margin - a.outlook.best.margin)
    : [];
  const firstOptions = useMemo(
    () =>
      putUp === "ours" ? firstPutUpOptions(players, opponents, unavailable, required, completed, predictions) : [],
    [putUp, players, opponents, unavailable, required, completed, predictions],
  );
  const firstChoice = firstOptions.find((option) => String(option.player.id) === playerId);
  const chosen = options.find(
    (option) => String(option.player.id) === playerId && (putUp === "opponent" || firstChoice),
  );
  const eligibleCounters =
    putUp === "ours"
      ? (firstChoice?.counters.map((counter) => counter.opponent).filter((other) => other != null) ?? [])
      : remaining;
  const displayedOptions =
    putUp === "ours" ? options.filter((option) => String(option.player.id) === playerId) : options;
  const used = players
    .filter((player) => played.has(player.id))
    .reduce((sum, player) => sum + (player.skill_level ?? 0), 0);
  const own = completed.reduce((sum, row) => sum + row.own, 0);
  const away = completed.reduce((sum, row) => sum + row.away, 0);
  function record() {
    if (!chosen || !opponent || completed.length >= 5) {
      return;
    }
    const [own, away] = score.split(":").map(Number);
    setCompleted((rows) => [...rows, { playerId: chosen.player.id, opponentId: opponent.id, own, away }]);
    setOpponentId("");
    setPlayerId("");
  }
  return (
    <section className="apa-card apa-live-strategy">
      <h2>Live match-night strategy</h2>
      <p className="apa-muted">
        Manual practice of match-night decisions. Results are temporary on this page, not official APA scores or saved
        plans. Bonus points excluded.
      </p>
      <div className="apa-strategy-metrics">
        <div>
          <strong>
            {own} – {away}
          </strong>
          <span>Team points</span>
        </div>
        <div>
          <strong>{used}/23</strong>
          <span>Skill used · {23 - used} left</span>
        </div>
        <div>
          <strong>{completed.length}/5</strong>
          <span>Matches completed</span>
        </div>
      </div>
      {outlook?.best ? (
        <CurrentMatchOutlook completed={completed} outlook={outlook} players={players} opponents={opponents} />
      ) : (
        <p className="apa-muted">No legal full matchup remains under current roster constraints.</p>
      )}
      {completed.length > 0 && (
        <ul className="apa-strategy-pairs">
          {completed.map((row) => (
            <li key={row.playerId}>
              <div>
                <strong>{players.find((p) => p.id === row.playerId)?.name}</strong>
                <span>vs. {opponents.find((p) => p.id === row.opponentId)?.name}</span>
              </div>
              <strong>
                {row.own}–{row.away}
              </strong>
            </li>
          ))}
        </ul>
      )}
      {completed.length < 5 && (
        <>
          <label className="apa-live-select">
            Who puts up first?
            <select
              value={putUp}
              onChange={(e) => {
                setPutUp(e.target.value);
                setOpponentId("");
                setPlayerId("");
              }}
            >
              <option value="opponent">Opponent</option>
              <option value="ours">Our team</option>
            </select>
          </label>
          {putUp === "ours" && (
            <FirstPutUpRecommendation
              firstOptions={firstOptions}
              predictions={predictions}
              playerId={playerId}
              setPlayerId={setPlayerId}
              setOpponentId={setOpponentId}
            />
          )}
          <label className="apa-live-select">
            {putUp === "ours" ? "Actual opponent counter" : "Opponent put-up"}
            <select
              value={opponentId}
              disabled={putUp === "ours" && !firstChoice}
              onChange={(e) => {
                setOpponentId(e.target.value);
                if (putUp === "opponent") {
                  setPlayerId("");
                }
              }}
            >
              <option value="">Choose opponent</option>
              {eligibleCounters.map((other) => (
                <option key={other.id} value={other.id}>
                  {other.name} · SL {skillLabel(other)}
                </option>
              ))}
            </select>
          </label>
          {opponent && (
            <>
              <h3>
                {putUp === "ours"
                  ? "Selected matchup · projected final score"
                  : "Legal responses · projected final score"}
              </h3>
              {displayedOptions.length ? (
                <CounterRecommendations
                  displayedOptions={displayedOptions}
                  putUp={putUp}
                  playerId={playerId}
                  setPlayerId={setPlayerId}
                />
              ) : (
                <p>No legal full lineup remains under current availability and must-play settings.</p>
              )}
              {chosen && (
                <div className="apa-strategy-actions">
                  <label className="apa-live-select">
                    Actual match points
                    <select value={score} onChange={(e) => setScore(e.target.value)}>
                      {["3:0", "2:0", "2:1", "1:2", "0:2", "0:3"].map((value) => (
                        <option key={value} value={value}>
                          {value.replace(":", "–")}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button type="button" onClick={record}>
                    Record completed match
                  </button>
                </div>
              )}
            </>
          )}
        </>
      )}
      {completed.length > 0 && (
        <button
          type="button"
          className="apa-secondary"
          onClick={() => {
            setCompleted((rows) => rows.slice(0, -1));
            setOpponentId("");
            setPlayerId("");
          }}
        >
          Undo last result
        </button>
      )}
    </section>
  );
}

function CurrentMatchOutlook({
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

function FirstPutUpRecommendation({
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

function CounterRecommendations({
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
