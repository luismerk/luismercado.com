import type { PracticeMatch } from "../types/practice";
import { opponentKey, practiceStatistics, gameOpponent } from "./practiceStatistics";
import { number, displayName } from "./practicePresentation";

type Props = {
  matches: PracticeMatch[];
  statPlayer: string;
  filter: string;
  selfName: string;
};

export function PracticeHeadToHead({ matches, statPlayer, filter, selfName }: Props) {
  const groups = new Map<string, string>();
  matches.forEach((match) =>
    match.games.forEach((game) => {
      const rival = gameOpponent(match, game, statPlayer);
      if (rival && (!filter || opponentKey(rival) === opponentKey(filter))) {
        groups.set(opponentKey(rival), rival);
      }
    }),
  );
  if (!groups.size) {
    return null;
  }
  return (
    <section className="apa-card">
      <h2>Head-to-head</h2>
      <p className="apa-muted">
        Rack streaks follow the selected filters in chronological order against each opponent; unrelated racks are
        skipped. 9-ball point differential is points earned minus points conceded, with no rate for opponents without
        9-ball racks.
      </p>
      <div className="apa-stat-table-wrap" tabIndex={0} aria-label="Head-to-head results">
        <table className="apa-stat-table">
          <thead>
            <tr>
              {[
                "Opponent",
                "Matches W–L–T",
                "Games W–L",
                "Win %",
                "Avg. innings",
                "Current rack streak",
                "Longest rack W streak",
                "Longest rack L streak",
                "9-ball racks",
                "9-ball point differential",
                "9-ball differential / rack",
              ].map((label) => (
                <th key={label} scope="col">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[...groups.values()].map((rival) => {
              const s = practiceStatistics(matches, statPlayer, rival);
              return (
                <tr key={opponentKey(rival)}>
                  <th scope="row">{displayName(rival, selfName)}</th>
                  <td>
                    {s.matchWins}–{s.matchLosses}–{s.ties}
                  </td>
                  <td>
                    {s.wins}–{s.losses}
                  </td>
                  <td>{number(s.gameWinRate, "%")}</td>
                  <td>{number(s.averageInnings)}</td>
                  <td>
                    {Math.abs(s.consistency.currentStreak)} {s.consistency.currentStreak > 0 ? "W" : "L"}
                  </td>
                  <td>{s.longest}</td>
                  <td>{s.consistency.longestLossStreak}</td>
                  <td>{s.nineBallGames}</td>
                  <td>{s.nineBallGames ? s.nineBallEfficiency.differential : "—"}</td>
                  <td>{number(s.nineBallEfficiency.differentialPerRack)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
