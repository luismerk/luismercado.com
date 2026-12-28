import type { PlayerSide, SavedPracticeMatch } from "../types/practice";
import { displayName } from "./practicePresentation";
import { playerWins, playerPoints, pointCount } from "./practiceStatistics";

type MatchScoreboardProps = {
  match: SavedPracticeMatch;
  selfName: string;
  disabled: boolean;
  onWin: (side: PlayerSide) => void;
};

function scoreFor(match: SavedPracticeMatch, side: PlayerSide): number {
  const name = match[`${side}_name`];
  if (match.race_unit === "points") {
    return playerPoints(match, name) + pointCount(match.point_order, side === "player" ? "1" : "2");
  }
  return match[`${side}_race_to`] == null ? playerWins(match, name) : match.scores[side];
}

export function MatchScoreboard({ match, selfName, disabled, onWin }: MatchScoreboardProps) {
  const nine = match.game_type === "nine_ball";
  return (
    <div className="apa-practice-scoreboard">
      {(["player", "opponent"] as const).map((side) => {
        const name = match[`${side}_name`];
        const target = match[`${side}_race_to`];
        return (
          <div key={side}>
            <span>{displayName(name, selfName)}</span>
            <strong>
              {scoreFor(match, side)}
              {target != null && <small> / {target}</small>}
              <small> {match.race_unit === "points" ? "pts" : "racks"}</small>
            </strong>
            {nine && (
              <span className="apa-muted">
                {playerWins(match, name)} rack wins · {playerPoints(match, name)} saved pts
              </span>
            )}
            {!match.finished && (
              <button disabled={disabled} onClick={() => onWin(side)}>
                {displayName(name, selfName)} {nine ? "9-ball +2" : "won game"}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
