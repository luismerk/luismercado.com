import type { CounterDelta, LiveCounter, SavedPracticeMatch } from "../types/practice";
import { Counter } from "./Counter";
import { displayName } from "./practicePresentation";
type Props = {
  match: SavedPracticeMatch;
  selfName: string;
  scoringBusy: boolean;
  adjust: (counter: LiveCounter) => (delta: CounterDelta) => Promise<boolean>;
};

export function RackCounters({ match, selfName, scoringBusy, adjust }: Props) {
  return (
    <>
        <Counter
            label="Innings"
            count={match.innings}
            busy={scoringBusy}
            onAdjust={adjust("innings")} 
          />
        <div className="apa-practice-scoreboard apa-compact-counter-grid">
          <Counter
            compact
            label={displayName(match.player_name, selfName) + " defenses"}
            count={match.player_defensive_shots}
            busy={scoringBusy}
            addDisabled={match.current_shooter !== "player"}
            onAdjust={adjust("player_defensive_shots")} 
          />
          <Counter
            compact
            label={displayName(match.opponent_name, selfName) + " defenses"}
            count={match.opponent_defensive_shots}
            busy={scoringBusy}
            addDisabled={match.current_shooter !== "opponent"}
            onAdjust={adjust("opponent_defensive_shots")} 
          />
        </div>
        {match.track_scratches && (
<div className="apa-practice-scoreboard apa-compact-counter-grid">
          <Counter
            compact
            label={displayName(match.player_name, selfName) + " scratches"}
            count={match.player_scratches}
            busy={scoringBusy}
            addDisabled={match.current_shooter !== "player"}
            onAdjust={adjust("player_scratches")} 
          />
          <Counter
            compact
            label={displayName(match.opponent_name, selfName) + " scratches"}
            count={match.opponent_scratches}
            busy={scoringBusy}
            addDisabled={match.current_shooter !== "opponent"}
            onAdjust={adjust("opponent_scratches")} 
          />
        </div>
)}
        <p className="apa-muted">Innings increase automatically after both players finish shooting. Use the inning counter for manual corrections. Every change is saved.</p>
    </>
  );
}
