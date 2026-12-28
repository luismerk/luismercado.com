import type { PracticeMatch } from "../types/practice";
import { finishLabels } from "./practiceFormHelpers";
import { IndividualMatchTrends } from "./IndividualMatchTrends";
import { BreakDetails } from "./BreakDetails";
import { ConsistencyDetails } from "./ConsistencyDetails";
import { RollingTrends } from "./RollingTrends";
import { number, displayName, matchTitle } from "./practicePresentation";
import { opponentKey, practiceStatistics, gameOpponent } from "./practiceStatistics";

export type StatsCategory = "all" | "overview" | "performance" | "eight" | "nine" | "opponents" | "records" | "activity" | "timing";

type StatsProps = {matches: PracticeMatch[]; statPlayer: string; filter: string; selfName: string; category?: StatsCategory; onOpenMatch: (id: number) => void; busy: boolean};

export function Stats({ matches, statPlayer, filter, selfName, category = "all", onOpenMatch, busy }: StatsProps) {
  const show = (...categories: StatsCategory[]) => category === "all" || categories.includes(category);
  const stats = practiceStatistics(matches, statPlayer, filter);
  const metrics: [string, string | number][] = [
    ["Completed matches", stats.matches], ["Match record (W–L–T)", [stats.matchWins, stats.matchLosses, stats.ties].join("–")], ["Match win rate", number(stats.matchWinRate, "%")],
    ["Games played", stats.games], ["Game record (W–L)", stats.wins + "–" + stats.losses], ["Game win rate", number(stats.gameWinRate, "%")],
    ["Total innings", stats.innings], ["Avg. innings", number(stats.averageInnings)], ["Longest win streak", stats.longest],
    ["Avg. innings per win", number(stats.inningsPerWin)], ["Avg. innings per loss", number(stats.inningsPerLoss)], ["Player adjusted innings/game", number(stats.playerAdjusted)],
    ["Opponent adjusted innings/game", number(stats.opponentAdjusted)], ["Player defenses (total / game)", stats.playerDefense + " / " + number(stats.playerDefenseRate)],
    ["Opponent defenses (total / game)", stats.opponentDefense + " / " + number(stats.opponentDefenseRate)]
  ];
  if (stats.scratchGames) {metrics.push(["Player scratches (total / tracked game)", stats.playerScratches + " / " + number(stats.playerScratchRate)], ["Opponent scratches (total / tracked game)", stats.opponentScratches + " / " + number(stats.opponentScratchRate)]);}
  if (stats.nineBallGames) {metrics.push(["9-ball points for", stats.pointsFor], ["9-ball points against", stats.pointsAgainst], ["9-ball points / rack", number(stats.pointsPerRack)]);}
  if (stats.nineBallGames && show("nine")) {
    const efficiency = stats.nineBallEfficiency;
    metrics.push(["9-ball point differential", efficiency.differential], ["Differential / rack", number(efficiency.differentialPerRack)], ["Point share", number(efficiency.pointShare, "%")], ["Opponent points / rack", number(efficiency.opponentPointsPerRack)], ["Points / completed inning", number(efficiency.pointsPerInning)], ["Opponent points / completed inning", number(efficiency.opponentPointsPerInning)], ["Racks included in inning efficiency", efficiency.eligibleRacks + " / " + stats.nineBallGames]);
  }
  const errorReasons = new Set(["eight_scratch", "eight_wrong_pocket", "eight_early"]);
  const knownLosses = stats.finishBreakdown.reduce((sum, row) => sum + row.losses, 0);
  const ownErrors = stats.finishBreakdown.filter(row => errorReasons.has(row.reason)).reduce((sum, row) => sum + row.losses, 0);
  const finishTrend = [...matches].sort((a, b) => a.played_on.localeCompare(b.played_on) || a.id - b.id)
    .map(match => {
      const result = practiceStatistics([match], statPlayer, filter);
      const known = result.finishBreakdown.reduce((sum, row) => sum + row.losses, 0);
      const errors = result.finishBreakdown.filter(row => errorReasons.has(row.reason)).reduce((sum, row) => sum + row.losses, 0);
      return { match, known, errors };
    }).filter(row => row.known).slice(-12);
  const groups = new Map<string, string>();
  matches.forEach(match => match.games.forEach(game => {
    const rival = gameOpponent(match, game, statPlayer);
    if (rival && (!filter || opponentKey(rival) === opponentKey(filter))) {groups.set(opponentKey(rival), rival);}
  }));
  return (
<>
    {show("overview", "eight", "nine") && (
<section className="apa-card">
      <h2>
{displayName(statPlayer, selfName)}
{' '}
practice statistics
</h2>
      <div className="apa-metrics apa-practice-metrics">
{metrics.map(([label, value]) => (
<div key={label} className="apa-card">
<strong>{value}</strong>
<span>{label}</span>
</div>
))}
</div>
      {!!stats.games && (
<p className="apa-muted">
Scratch totals recorded in
{stats.scratchGames}
{' '}
of
{stats.games}
{' '}
games.
</p>
)}
      {!!stats.finishKnown && (
<>
<h3>8-ball finish results</h3>
<div className="apa-stat-table-wrap">
<table className="apa-stat-table">
<thead>
<tr>
<th scope="col">Finish</th>
<th scope="col">Wins</th>
<th scope="col">Losses</th>
</tr>
</thead>
<tbody>
{stats.finishBreakdown.map(row => (
<tr key={row.reason}>
<th scope="row">{finishLabels[row.reason]}</th>
<td>{row.wins}</td>
<td>{row.losses}</td>
</tr>
))}
</tbody>
</table>
</div>
<p className="apa-muted">
Finish reasons recorded in
{stats.finishKnown}
{' '}
of
{stats.eightBallGames}
{' '}
8-ball games.
</p>
</>
)}
      <p className="apa-muted">Completed games for the selected player only. Match win rate excludes rotating sessions and includes ties as non-wins. Adjusted innings subtract that player's defenses from each game's innings, with a zero minimum. These are practice metrics, not APA skill ratings.</p>
    </section>
)}
    {show("nine") && !!stats.nineBallGames && (
<section className="apa-card">
      <h2>9-ball efficiency by rack outcome</h2>
      <div className="apa-stat-table-wrap" tabIndex={0} aria-label="9-ball efficiency by rack outcome">
<table className="apa-stat-table">
<thead>
<tr>
<th scope="col">Metric</th>
{stats.nineBallByOutcome.map(row => <th key={row.label} scope="col">{row.label}</th>)}
</tr>
</thead>
<tbody>
        {([["Recorded racks", "racks", ""], ["Points per rack", "pointsPerRack", ""], ["Point differential per rack", "differentialPerRack", ""], ["Share of awarded points", "pointShare", "%"], ["Points per completed inning", "pointsPerInning", ""], ["Racks eligible for inning rate", "eligibleRacks", ""]] as const).map(([label, key, suffix]) => (
<tr key={key}>
<th scope="row">{label}</th>
{stats.nineBallByOutcome.map(row => <td key={row.label}>{number(row[key], suffix)}</td>)}
</tr>
))}
      </tbody>
</table>
</div>
      <p className="apa-muted">Completed racks only. Point share divides points earned by points awarded to either player; dead balls are excluded. Inning efficiency divides points in positive-inning racks by their total completed innings. Shooting-turn and offensive-only inning rates are unavailable because historical turns and defensive innings are not separately recorded.</p>
    </section>
)}
    {show("records") && !!stats.games && (
<section className="apa-card">
      <h2>Personal records</h2>
      <p className="apa-muted">Best results within the selected filters. Missing scratch counts interrupt scratch-free streaks.</p>
      <div className="apa-metrics apa-practice-metrics">
{([
        ["Longest rack win streak", stats.longest],
        ["Longest match win streak", stats.records.longestMatchStreak],
        ["Fewest innings in an 8-ball win", stats.records.fewestWinningInnings],
        ["Most 9-ball points in a rack", stats.records.mostPoints],
        ["Best 9-ball points per inning", number(stats.records.bestPointsPerInning)],
        ["Best match 9-ball points per inning", number(stats.records.bestMatchPointsPerInning)],
        ["Longest scratch-free rack streak", stats.records.longestScratchFree],
        ["Most racks in one day", stats.records.mostRacksPerDay],
        ["Recorded 8-balls on the break", stats.records.eightOnBreak]
      ] as const).map(([label, value]) => (
<div key={label} className="apa-card">
<strong>{value ?? "—"}</strong>
<span>{label}</span>
</div>
))}
</div>
      <h3>Record dates</h3>
       {!stats.milestones.length && <p className="apa-muted">No qualifying discipline records yet.</p>}
       {stats.milestones.map(row => (
<div key={row.label} className="apa-card">
<strong>{row.label}</strong>
<p>{row.label === "First recorded 8-ball on the break" ? row.date : number(row.value) + " · " + row.date}</p>
<button type="button" className="apa-secondary" disabled={busy} onClick={() => onOpenMatch(row.matchId)}>View source match</button>
</div>
))}
       <p className="apa-muted">Record dates show when the best result was first achieved within the selected filters. Daily totals link to the last qualifying rack’s match on that day. Match efficiency uses finished non-rotating 9-ball matches and only positive-inning racks. Match streaks exclude rotating sessions.</p>
    </section>
)}
    {show("performance") && !!stats.games && (
<section className="apa-card">
      <h2>Consistency and streaks</h2>
      <p className="apa-muted">
Last
{stats.consistency.recentResults.length}
{' '}
qualifying racks, oldest to newest.
</p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(28px, 1fr))", gap: 4 }}>
        {stats.consistency.recentResults.map((result, index) => <span key={index} aria-label={"Rack " + (index + 1) + ": " + (result === "W" ? "Win" : "Loss")} style={{ textAlign: "center", padding: 4, borderRadius: 4, border: "1px solid currentColor", background: result === "W" ? "rgba(22, 131, 75, .2)" : "rgba(190, 55, 55, .2)" }}>{result}</span>)}
      </div>
      <div className="apa-metrics apa-practice-metrics">
{([
        ["Current streak", Math.abs(stats.consistency.currentStreak) + (stats.consistency.currentStreak > 0 ? " W" : " L")],
        ["Longest win streak", stats.longest],
        ["Longest loss streak", stats.consistency.longestLossStreak]
      ] as const).map(([label, value]) => (
<div key={label} className="apa-card">
<strong>{value}</strong>
<span>{label}</span>
</div>
))}
</div>
      <ConsistencyDetails consistency={stats.consistency} />
       <h3>Session progression</h3>
      <p className="apa-muted">
First versus last half of qualifying racks in
{stats.consistency.progression.sessions}
{' '}
finished sessions. Single-rack sessions and odd middle racks are excluded.
</p>
      {(["early", "late"] as const).map(key => {
        const row = stats.consistency.progression[key];
        const rate = row.racks ? row.wins * 100 / row.racks : null;
        return (
<div key={key}>
<p>
{key === "early" ? "Early session" : "Late session"}
: 
{' '}
{row.wins}
/
{row.racks}
{' '}
wins · 
{' '}
{number(rate, "%")}
</p>
{rate != null && <div className="apa-practice-bar" aria-hidden="true"><div style={{ width: rate + "%" }} /></div>}
</div>
);
      })}
    </section>
)}
    {show("performance") && !!stats.games && <RollingTrends rolling={stats.rolling} rollingMatches={stats.rollingMatches} />}
    {show("eight") && !!stats.finishKnown && (
<section className="apa-card">
      <h2>8-ball finish analysis</h2>
      <p className="apa-muted">Wins and losses by recorded finish reason. Each bar shows its share of known finishes.</p>
      {stats.finishBreakdown.map(row => (
<div key={row.reason}>
        <p>
{finishLabels[row.reason]}
{' '}
· 
{' '}
{row.wins}
{' '}
wins / 
{' '}
{row.losses}
{' '}
losses (
{number((row.wins + row.losses) * 100 / stats.finishKnown, "%")}
)
</p>
        <div className="apa-practice-bar" aria-hidden="true"><div style={{ width: (row.wins + row.losses) * 100 / stats.finishKnown + "%" }} /></div>
      </div>
))}
      <h3>Losses from own 8-ball errors</h3>
      <p>
{ownErrors}
{' '}
of 
{' '}
{knownLosses}
{' '}
losses with known finish reasons (
{knownLosses ? number(ownErrors * 100 / knownLosses, "%") : "—"}
)
</p>
      <p className="apa-muted">Includes scratches on the 8-ball, wrong pocket and early 8-ball. Unknown finishes are excluded from percentages.</p>
      {!!finishTrend.length && (
<>
<h3>Recent avoidable loss rate</h3>
<p className="apa-muted">Last 12 matches with known loss reasons, oldest to newest. Bars use a 0–100% scale.</p>
        {finishTrend.map(({ match, known, errors }) => (
<div className="apa-practice-trend" key={match.id}>
          <span>
{match.played_on}
{' '}
· 
{' '}
{matchTitle(match, selfName)}
</span>
          <div className="apa-practice-bar" aria-hidden="true"><div style={{ width: errors * 100 / known + "%" }} /></div>
          <span>
{errors}
/
{known}
{' '}
· 
{' '}
{number(errors * 100 / known, "%")}
</span>
        </div>
))}
</>
)}
    </section>
)}
    {show("eight", "nine", "performance") && !!stats.games && <BreakDetails stats={stats} />}
    {show("opponents") && !!groups.size && (
<section className="apa-card">
      <h2>Head-to-head</h2>
      <p className="apa-muted">Rack streaks follow the selected filters in chronological order against each opponent; unrelated racks are skipped. 9-ball point differential is points earned minus points conceded, with no rate for opponents without 9-ball racks.</p>
      <div className="apa-stat-table-wrap" tabIndex={0} aria-label="Head-to-head results">
<table className="apa-stat-table">
<thead><tr>{["Opponent", "Matches W–L–T", "Games W–L", "Win %", "Avg. innings", "Current rack streak", "Longest rack W streak", "Longest rack L streak", "9-ball racks", "9-ball point differential", "9-ball differential / rack"].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
<tbody>
        {[...groups.values()].map(rival => {
          const s = practiceStatistics(matches, statPlayer, rival);
          return (
<tr key={opponentKey(rival)}>
<th scope="row">{displayName(rival, selfName)}</th>
<td>
{s.matchWins}
–
{s.matchLosses}
–
{s.ties}
</td>
<td>
{s.wins}
–
{s.losses}
</td>
<td>{number(s.gameWinRate, "%")}</td>
<td>{number(s.averageInnings)}</td>
<td>
{Math.abs(s.consistency.currentStreak)} 
{' '}
{s.consistency.currentStreak > 0 ? "W" : "L"}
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
)}
    {show("performance") && <IndividualMatchTrends matches={matches} player={statPlayer} opponent={filter} selfName={selfName} />}
  </>
);
}
