import { number } from "./practicePresentation";
import type { practiceStatistics } from "./practiceStatistics";
type PracticeStats = ReturnType<typeof practiceStatistics>;


export function BreakDetails({ stats }: {stats: PracticeStats}) {
  return (
<section className="apa-card">
    <h2>Break advantage</h2>
    <p className="apa-muted">
Breaker recorded in{' '}
{stats.breakKnown}
{' '}
of{' '}
{stats.games}
{' '}
racks. Unknown breakers are excluded.
</p>
    {stats.breakResults.map(row => (
<div key={row.label}>
      <p>
{row.label}
: 
{' '}
{row.wins}
/
{row.games}
{' '}
wins · 
{' '}
{number(row.winRate, "%")}
</p>
      {row.games > 0 && <div className="apa-practice-bar" aria-hidden="true"><div style={{ width: row.winRate + "%" }} /></div>}
      <p className="apa-muted">
Average innings:
{number(row.averageInnings)}
{row.nineGames > 0 && " · 9-ball: " + number(row.pointsPerRack) + " points/rack (" + row.nineGames + " racks)"}
</p>
    </div>
))}
    <p>
Break advantage:
{number(stats.breakAdvantage, " percentage points")}
</p>
    {stats.breakByDiscipline.filter(group => group.rows.some(row => row.games)).map(group => (
<div key={group.gameType}>
      <h3>{group.gameType === "eight_ball" ? "8-ball" : "9-ball"}</h3>
      {group.rows.map(row => (
<p key={row.label}>
{row.label}
: 
{' '}
{row.wins}
/
{row.games}
{' '}
· 
{' '}
{number(row.winRate, "%")}
</p>
))}
      <p>
Difference:
{number(group.rows[0].winRate !== null && group.rows[1].winRate !== null ? group.rows[0].winRate - group.rows[1].winRate : null, " percentage points")}
</p>
    </div>
))}
    <p>
Actual lag wins:{' '}
{stats.lagWins}
/
{stats.lagKnown}
{' '}
·{' '}
{number(stats.lagRate, "%")}
</p>
    <p>
First break:{' '}
{stats.firstBreakWins}
/
{stats.firstBreakKnown}
{' '}
·{' '}
{number(stats.firstBreakRate, "%")}
</p>
    <p className="apa-muted">First-break selection and actual lag outcomes are recorded separately. Winner breaks can affect these observed rates; differences are descriptive, not causal.</p>
  </section>
);
}
