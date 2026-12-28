import { number } from "./practicePresentation";
import type { practiceStatistics } from "./practiceStatistics";

type PracticeStats = ReturnType<typeof practiceStatistics>;

export function ConsistencyDetails({ consistency }: Pick<PracticeStats, "consistency">) {
  return (
    <>
      <h3>Recent form</h3>
      <div className="apa-metrics apa-practice-metrics">
        {consistency.recentForm.map((row) => (
          <div className="apa-card" key={row.size}>
            <strong>{number(row.winRate, "%")}</strong>
            <span>
              Last {row.racks} of {row.size} racks · {row.wins} wins
            </span>
          </div>
        ))}
      </div>
      <h3>Momentum and recovery</h3>
      {(["afterWin", "afterLoss"] as const).map((key) => {
        const row = consistency.transitions[key];
        const rate = row.racks ? (row.wins * 100) / row.racks : null;
        const label = key === "afterWin" ? "Win after a win" : "Win after a loss";
        return (
          <div key={key}>
            <p>
              {label}: {row.wins}/{row.racks} · {number(rate, "%")}
            </p>
            {rate != null && (
              <div className="apa-practice-bar" aria-hidden="true">
                <div style={{ width: rate + "%" }} />
              </div>
            )}
          </div>
        );
      })}
      <p className="apa-muted">
        Consecutive qualifying racks in chronological order, including across sessions. These are observed rates, not
        predictions.
      </p>
    </>
  );
}
