import type { CounterDelta, PlayerSide, SavedPracticeMatch } from "../types/practice";
import { Counter } from "./Counter";
import { displayName } from "./practicePresentation";
import { pointCount } from "./practiceStatistics";
type Props = {
  match: SavedPracticeMatch;
  selfName: string;
  scoringBusy: boolean;
  adjustPoint: (side: PlayerSide) => (delta: CounterDelta) => Promise<boolean>;
};

export function NineBallCounters({ match, selfName, scoringBusy, adjustPoint }: Props) {
  return (
    <>
      <div className="apa-practice-scoreboard">
        {(
          [
            [match.player_name, "player", "1"],
            [match.opponent_name, "opponent", "2"],
          ] as const
        ).map(([name, side, digit]) => (
          <Counter
            key={side}
            label={displayName(name, selfName) + " regular balls"}
            count={pointCount(match.point_order, digit)}
            busy={scoringBusy}
            max={8 - pointCount(match.point_order, digit === "1" ? "2" : "1")}
            onAdjust={adjustPoint(side)}
          />
        ))}
      </div>
      <p className="apa-muted">
        Each regular ball is 1 point. Record the 9-ball above for 2 points and to finish the rack. Points races finish
        after the rack; the first player to reach their target wins.
      </p>
    </>
  );
}
