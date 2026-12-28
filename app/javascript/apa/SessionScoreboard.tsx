import type { SavedPracticeMatch } from "../types/practice";
import { participants, gameOpponent, playerWins, playerPoints, opponentKey } from "./practiceStatistics";
import { displayName } from "./practicePresentation";

export function SessionScoreboard({ match, selfName }: { match: SavedPracticeMatch; selfName: string }) {
  const nine = match.game_type === "nine_ball";
  return (
    <div className="apa-practice-scoreboard" aria-label="Session scores">
      {participants(match).map((name) => {
        const played = match.games.filter((game) => gameOpponent(match, game, name) !== null).length;
        const wins = playerWins(match, name);
        const rate = played ? Math.round((wins * 100) / played) : null;
        return (
          <div key={opponentKey(name)}>
            <span>{displayName(name, selfName)}</span>
            <strong>
              {wins}
              <small> {wins === 1 ? "rack won" : "racks won"}</small>
            </strong>
            <span>
              {played} {played === 1 ? "rack played" : "racks played"}
            </span>
            <span>{rate == null ? "—" : rate + "%"} win rate</span>
            {rate != null && (
              <div className="apa-practice-bar" aria-hidden="true">
                <div style={{ width: rate + "%" }} />
              </div>
            )}
            {nine && <span className="apa-muted">{playerPoints(match, name)} saved pts</span>}
          </div>
        );
      })}
    </div>
  );
}
