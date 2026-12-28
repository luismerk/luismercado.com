import type { PracticeActionArgs, SavedPracticeMatch } from "../types/practice";
import { nullableSide, counters, scratchCounters } from "./practiceFormHelpers";
import { displayName, breakerLabel } from "./practicePresentation";

type GameSetupProps = {
  match: SavedPracticeMatch;
  selfName: string;
  busy: boolean;
  action: (...args: PracticeActionArgs) => Promise<boolean>;
};

export function GameSetup({ match, selfName, busy, action }: GameSetupProps) {
  let lagWinner = "";
  if (match.lag_winner_name === match.player_name) {
    lagWinner = "player";
  } else if (match.lag_winner_name === match.opponent_name) {
    lagWinner = "opponent";
  }
  const canCancel = canCancelGame(match);

  return (
    <>
      <h2>Game {match.games.length + 1}</h2>
      {match.can_choose_breaker && !match.games.length && (
        <div className="apa-roster-form">
          <label>
            Actual lag winner (optional)
            <select
              value={lagWinner}
              disabled={busy}
              onChange={(e) => action("record_lag", { side: nullableSide(e.target.value) })}
            >
              <option value="">Unknown / no lag</option>
              <option value="player">{displayName(match.player_name, selfName)}</option>
              <option value="opponent">{displayName(match.opponent_name, selfName)}</option>
            </select>
          </label>
        </div>
      )}
      {match.can_choose_breaker ? (
        <div className="apa-roster-form">
          <label>
            {match.games.length ? "Choose next breaker" : "Choose first breaker"}
            <select
              value={match.breaker || ""}
              disabled={busy}
              onChange={(e) => action("choose_breaker", { breaker: nullableSide(e.target.value) })}
            >
              <option value="">Not selected</option>
              <option value="player">{displayName(match.player_name, selfName)}</option>
              <option value="opponent">{displayName(match.opponent_name, selfName)}</option>
            </select>
          </label>
          {match.breaker && (
            <p>
              <strong>{breakerLabel(match, selfName)} breaks first.</strong>
            </p>
          )}
        </div>
      ) : (
        <p>
          <strong>{match.breaker ? breakerLabel(match, selfName) + " breaks first." : "Breaker not recorded."}</strong>
        </p>
      )}
      {!match.game_started ? (
        <button disabled={busy || !match.breaker} onClick={() => action("start_game")}>
          Start game
        </button>
      ) : (
        <p role="status">
          <strong>Game in progress</strong>
        </p>
      )}
      {canCancel && (
        <button className="apa-secondary" disabled={busy} onClick={() => action("cancel_game")}>
          Cancel game start
        </button>
      )}
    </>
  );
}

function canCancelGame(match: SavedPracticeMatch) {
  return (
    match.game_started &&
    [...counters, ...scratchCounters].every((key) => (match[key] ?? 0) === 0) &&
    !match.point_order &&
    !match.turn_start
  );
}
