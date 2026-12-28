import type { PracticeMatch } from "../types/practice";
import { practiceStatistics } from "./practiceStatistics";
import { comparisonPeriods } from "./practicePeriods";
import { localDate, number } from "./practicePresentation";
type PeriodProps = {
  matches: PracticeMatch[];
  player: string;
  opponent: string;
  from: string;
  to: string;
};

export function PeriodComparison({ matches, player, opponent, from, to }: PeriodProps) {
  const periods = comparisonPeriods(from, to, localDate());
  if (!periods) {
    return null;
  }
  const statsFor = (period: { from: string; to: string }) => {
    const qualifying = matches.filter((match) => match.played_on >= period.from && match.played_on <= period.to);
    return practiceStatistics(qualifying, player, opponent);
  };
  const current = statsFor(periods.current);
  const previous = statsFor(periods.previous);
  const metrics = [
    ["Rack win rate", "gameWinRate", "%"],
    ["Match win rate", "matchWinRate", "%"],
    ["Innings per rack", "averageInnings", ""],
    ["Scratches per tracked rack", "playerScratchRate", ""],
  ] as const;
  return (
    <section className="apa-card">
      <h2>Period comparison</h2>
      <p className="apa-muted">
        {periods.current.from} – {periods.current.to} vs {periods.previous.from} – {periods.previous.to}. Without a
        start date, compares 30 days.
      </p>
      <p>
        {current.games} vs {previous.games} racks · {current.matches} vs {previous.matches} completed matches ·{" "}
        {current.scratchGames} vs {previous.scratchGames} scratch-tracked racks
      </p>
      <div className="apa-stat-table-wrap">
        <table className="apa-stat-table">
          <thead>
            <tr>
              {["Metric", "Current", "Previous", "Change"].map((label) => (
                <th key={label} scope="col">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {metrics.map(([label, key, suffix]) => {
              const a = current[key];
              const b = previous[key];
              const delta = a == null || b == null ? null : a - b;
              return (
                <tr key={key}>
                  <th scope="row">{label}</th>
                  <td>{number(a, suffix)}</td>
                  <td>{number(b, suffix)}</td>
                  <td>
                    {delta !== null && delta > 0 ? "+" : ""}
                    {number(delta, suffix ? " pp" : "")}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
