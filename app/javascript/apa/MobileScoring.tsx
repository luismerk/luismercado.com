import type { SavedPracticeMatch, PlayerSide } from "../types/practice";
import { displayName } from "./practicePresentation";
import { playerPoints, playerWins } from "./practiceStatistics";
import { TurnElapsed } from "./TurnElapsed";

interface MobileScoringProps {
  match: SavedPracticeMatch;
  selfName: string;
  disabled: boolean;
  onWin: (side: PlayerSide) => void;
  onEndTurn: (side: PlayerSide) => void;
}

export function MobileScoring({ match, selfName, disabled, onWin, onEndTurn }: MobileScoringProps) {
  const shooter = match.current_shooter;
  const showEndTurn = !match.finished && match.game_started && !!shooter;
  return (
    <>
      {!match.finished && match.game_started && (
        <div className="apa-mobile-winner">
          {(["player", "opponent"] as const).map((side) => {
            const name = match[`${side}_name`];
            const target = match[`${side}_race_to`];
            const pointMarker = side === "player" ? "1" : "2";
            const draftPoints = [...match.point_order].filter((point) => point === pointMarker).length;
            const score =
              match.race_unit === "points" ? playerPoints(match, name) + draftPoints : playerWins(match, name);
            const total = (kind: "defensive_shots" | "scratches") => {
              let count = match[`${side}_${kind}`];
              for (const game of match.games) {
                for (const slot of ["player", "opponent"] as const) {
                  if (game[`${slot}_name`].toLowerCase() === name.toLowerCase()) {
                    count += game[`${slot}_${kind}`] ?? 0;
                  }
                }
              }
              return count;
            };
            const hill = target != null && target - score === 1;
            return (
              <div key={side} className="apa-mobile-score" data-side={side}>
                <div className="apa-mobile-score-info">
                  <strong>{displayName(name, selfName)}</strong>
                  <small>
                    D:{total("defensive_shots")}
                    {match.track_scratches && ` S:${total("scratches")}`}
                  </small>
                </div>
                <div className="apa-mobile-score-value">
                  <strong>
                    {score}
                    {target != null && `/${target}`}
                  </strong>
                  {hill && <small className="apa-mobile-hill">HILL</small>}
                </div>
                <button
                  type="button"
                  aria-label={`Mark ${displayName(name, selfName)} winner`}
                  disabled={disabled}
                  onClick={() => onWin(side)}
                >
                  WIN
                </button>
              </div>
            );
          })}
        </div>
      )}
      {showEndTurn && shooter && (
        <>
          <div className="apa-mobile-end-turn" data-shooter={shooter}>
            <button type="button" disabled={disabled} onClick={() => onEndTurn(shooter)}>
              <span>
                {`End ${displayName(shooter === "player" ? match.player_name : match.opponent_name, selfName)}'s turn`}{" "}
                <small
                  className="apa-mobile-inning"
                  aria-label={`${match.half_inning ? "Bottom" : "Top"} of inning ${match.innings + 1}`}
                >
                  {match.half_inning ? "BOT" : "TOP"} {match.innings + 1}
                </small>{" "}
                <TurnElapsed startedAt={match.current_turn_started_at} />
              </span>
            </button>
          </div>
        </>
      )}
    </>
  );
}
