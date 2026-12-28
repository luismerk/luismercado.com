import { number } from "./practicePresentation";
import type { practiceStatistics } from "./practiceStatistics";

type PracticeStats = ReturnType<typeof practiceStatistics>;

export function BreakDetails({ stats }: { stats: PracticeStats }) {
  const disciplines = stats.breakByDiscipline.filter((group) => group.rows.some((row) => row.games));

  return (
    <section className="apa-card">
      <h2>Break advantage</h2>
      <p className="apa-muted">
        {`Breaker recorded in ${stats.breakKnown} of ${stats.games} racks. Unknown breakers are excluded.`}
      </p>
      {stats.breakResults.map((row) => {
        const nineBall =
          row.nineGames > 0 && ` · 9-ball: ${number(row.pointsPerRack)} points/rack (${row.nineGames} racks)`;
        return (
          <div key={row.label}>
            <p>
              {row.label}: {row.wins}/{row.games} wins · {number(row.winRate, "%")}
            </p>
            {row.games > 0 && (
              <div className="apa-practice-bar" aria-hidden="true">
                <div style={{ width: row.winRate + "%" }} />
              </div>
            )}
            <p className="apa-muted">
              Average innings: {number(row.averageInnings)}
              {nineBall}
            </p>
          </div>
        );
      })}
      <p>Break advantage: {number(stats.breakAdvantage, " percentage points")}</p>
      {disciplines.map((group) => {
        const firstRate = group.rows[0].winRate;
        const secondRate = group.rows[1].winRate;
        const difference = firstRate !== null && secondRate !== null ? firstRate - secondRate : null;
        return (
          <div key={group.gameType}>
            <h3>{group.gameType === "eight_ball" ? "8-ball" : "9-ball"}</h3>
            {group.rows.map((row) => (
              <p key={row.label}>
                {row.label}: {row.wins}/{row.games} · {number(row.winRate, "%")}
              </p>
            ))}
            <p>Difference: {number(difference, " percentage points")}</p>
          </div>
        );
      })}
      <p>
        Actual lag wins: {stats.lagWins}/{stats.lagKnown} · {number(stats.lagRate, "%")}
      </p>
      <p>
        First break: {stats.firstBreakWins}/{stats.firstBreakKnown} · {number(stats.firstBreakRate, "%")}
      </p>
      <p className="apa-muted">
        First-break selection and actual lag outcomes are recorded separately. Winner breaks can affect these observed
        rates; differences are descriptive, not causal.
      </p>
    </section>
  );
}
