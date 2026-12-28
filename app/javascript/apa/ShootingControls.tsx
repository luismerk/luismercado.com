import type { PracticeActionArgs, SavedPracticeMatch } from "../types/practice";
import { displayName } from "./practicePresentation";
type Props = {
  match: SavedPracticeMatch;
  selfName: string;
  scoringBusy: boolean;
  action: (...args: PracticeActionArgs) => Promise<boolean>;
};
function shootingStatus(match: SavedPracticeMatch, side: "player" | "opponent") {
  if (match.current_shooter === side) {
    return "At the table";
  }
  return match.current_shooter ? "Waiting" : "Not started";
}
function inningStatus(match: SavedPracticeMatch) {
  if (!match.game_started) {
    return "Waiting to start";
  }
  return match.half_inning ? "Half inning completed" : "Full inning boundary";
}

export function ShootingControls({ match, selfName, scoringBusy, action }: Props) {
  return (
    <>
      <div className="apa-practice-scoreboard">
        {(
          [
            [match.player_name, "player"],
            [match.opponent_name, "opponent"],
          ] as const
        ).map(([name, side]) => (
          <div key={side} style={{ outline: match.current_shooter === side ? "2px solid currentColor" : undefined }}>
            <strong style={{ fontSize: "1rem" }}>{displayName(name, selfName)}</strong>
            <span>{shootingStatus(match, side)}</span>
            <button
              disabled={scoringBusy || (!!match.current_shooter && match.current_shooter !== side)}
              onClick={() => action("end_turn", { side })}
            >
              Done shooting
            </button>
          </div>
        ))}
      </div>
      <p aria-live="polite">{inningStatus(match)}</p>
      <button
        className="apa-secondary"
        disabled={scoringBusy || !match.turn_start || (!match.half_inning && !match.innings)}
        onClick={() => action("undo_turn")}
      >
        Undo last shooting turn
      </button>
    </>
  );
}
