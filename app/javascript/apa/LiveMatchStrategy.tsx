import type { LineupPlayer, PlayerId } from "../types/apa.ts";
import type { PredictionMatrix } from "./lineupProjection.ts";
import type { CompletedPair, LiveOutlook } from "./liveMatchStrategy.ts";
import { skillLabel } from "./lineupCombinations";
import { useMemo, useState } from "react";
import { liveOptions, liveOutlook, firstPutUpOptions } from "./liveMatchStrategy";
import { CurrentMatchOutlook, FirstPutUpRecommendation, CounterRecommendations } from "./LiveStrategyRecommendations";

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
  const outlook = liveOutlook(players, opponents, { unavailable, required, completed }, predictions);
  const options = opponent
    ? liveOptions(players, { unavailable, required, completed }, opponent.id, predictions)
        .map((option) => ({
          ...option,
          outlook: liveOutlook(
            players,
            opponents,
            { unavailable, required, completed, fixed: { playerId: option.player.id, opponentId: opponent.id } },
            predictions,
          ),
        }))
        .filter(
          (option): option is typeof option & { outlook: LiveOutlook & { best: NonNullable<LiveOutlook["best"]> } } =>
            Boolean(option.outlook?.best),
        )
        .sort((a, b) => b.outlook.margin - a.outlook.margin || b.outlook.best.margin - a.outlook.best.margin)
    : [];
  const firstOptions = useMemo(
    () =>
      putUp === "ours" ? firstPutUpOptions(players, opponents, { unavailable, required, completed }, predictions) : [],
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
