import type { PracticeMatch } from "../types/practice";
import { practiceStatistics } from "./practiceStatistics";
import { finishLabels } from "./practiceFormHelpers";
import { number, matchTitle } from "./practicePresentation";

type Props = {
  matches: PracticeMatch[];
  stats: ReturnType<typeof practiceStatistics>;
  statPlayer: string;
  filter: string;
  selfName: string;
};

export function EightBallFinishAnalysis({ matches, stats, statPlayer, filter, selfName }: Props) {
  const errorReasons = new Set(["eight_scratch", "eight_wrong_pocket", "eight_early"]);
  const knownLosses = stats.finishBreakdown.reduce((sum, row) => sum + row.losses, 0);
  const ownErrors = stats.finishBreakdown
    .filter((row) => errorReasons.has(row.reason))
    .reduce((sum, row) => sum + row.losses, 0);
  const finishTrend = [...matches]
    .sort((a, b) => a.played_on.localeCompare(b.played_on) || a.id - b.id)
    .map((match) => {
      const result = practiceStatistics([match], statPlayer, filter);
      const known = result.finishBreakdown.reduce((sum, row) => sum + row.losses, 0);
      const errors = result.finishBreakdown
        .filter((row) => errorReasons.has(row.reason))
        .reduce((sum, row) => sum + row.losses, 0);
      return { match, known, errors };
    })
    .filter((row) => row.known)
    .slice(-12);
  return (
    <section className="apa-card">
      <h2>8-ball finish analysis</h2>
      <p className="apa-muted">
        Wins and losses by recorded finish reason. Each bar shows its share of known finishes.
      </p>
      {stats.finishBreakdown.map((row) => (
        <div key={row.reason}>
          <p>
            {finishLabels[row.reason]} · {row.wins} wins / {row.losses} losses (
            {number(((row.wins + row.losses) * 100) / stats.finishKnown, "%")})
          </p>
          <div className="apa-practice-bar" aria-hidden="true">
            <div style={{ width: ((row.wins + row.losses) * 100) / stats.finishKnown + "%" }} />
          </div>
        </div>
      ))}
      <h3>Losses from own 8-ball errors</h3>
      <p>
        {ownErrors} of {knownLosses} losses with known finish reasons (
        {knownLosses ? number((ownErrors * 100) / knownLosses, "%") : "—"})
      </p>
      <p className="apa-muted">
        Includes scratches on the 8-ball, wrong pocket and early 8-ball. Unknown finishes are excluded from percentages.
      </p>
      {!!finishTrend.length && (
        <>
          <h3>Recent avoidable loss rate</h3>
          <p className="apa-muted">
            Last 12 matches with known loss reasons, oldest to newest. Bars use a 0–100% scale.
          </p>
          {finishTrend.map(({ match, known, errors }) => (
            <div className="apa-practice-trend" key={match.id}>
              <span>
                {match.played_on} · {matchTitle(match, selfName)}
              </span>
              <div className="apa-practice-bar" aria-hidden="true">
                <div style={{ width: (errors * 100) / known + "%" }} />
              </div>
              <span>
                {errors}/{known} · {number((errors * 100) / known, "%")}
              </span>
            </div>
          ))}
        </>
      )}
    </section>
  );
}
