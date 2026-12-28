import type { PracticeGame, PracticeMatch } from "../types/practice";
import { gameInterval, timingLabel } from "./TurnTiming";

interface GameElapsedCellProps {
  game: PracticeGame;
  match: PracticeMatch;
}

export function GameElapsedCell({ game, match }: GameElapsedCellProps) {
  const turns = (game.turn_durations || []).filter(
    turn => Number.isFinite(turn.seconds) && turn.seconds >= 0,
  );
  const expectedTurns = game.innings * 2 + (game.half_inning ? 1 : 0) + 1;
  const complete = turns.length === expectedTurns
    && turns.every((turn, index) => turn.index === index);
  const previous = match.games.find(
    item => item.game_number === game.game_number - 1,
  );
  const elapsed = complete
    ? turns.reduce((sum, turn) => sum + turn.seconds, 0)
    : gameInterval(previous, game, match.created_at);
  const description = complete
    ? "Sum of recorded turns"
    : "Estimated interval from match creation or previous game completion; includes downtime";
  const label = (!complete && elapsed !== null ? "≈ " : "") + timingLabel(elapsed);

  return (
    <td>
      <span title={description}>{label}</span>
    </td>
  );
}
