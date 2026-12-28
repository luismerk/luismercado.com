import type { PracticeMatch } from "../types/practice";
import { finishLabels } from "./practiceFormHelpers";
import { IndividualMatchTrends } from "./IndividualMatchTrends";
import { BreakDetails } from "./BreakDetails";
import { PracticeConsistency } from "./PracticeConsistency";
import { PracticeRecords } from "./PracticeRecords";
import { NineBallEfficiency } from "./NineBallEfficiency";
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
      <h2>{displayName(statPlayer, selfName)} practice statistics</h2>
      <div className="apa-metrics apa-practice-metrics">{metrics.map(([label, value]) => <div key={label} className="apa-card"><strong>{value}</strong><span>{label}</span></div>)}</div>
      {!!stats.games && <p className="apa-muted">Scratch totals recorded in {stats.scratchGames} of {stats.games} games.</p>}
      {!!stats.finishKnown && <><h3>8-ball finish results</h3><div className="apa-stat-table-wrap"><table className="apa-stat-table"><thead><tr><th scope="col">Finish</th><th scope="col">Wins</th><th scope="col">Losses</th></tr></thead><tbody>{stats.finishBreakdown.map(row => <tr key={row.reason}><th scope="row">{finishLabels[row.reason]}</th><td>{row.wins}</td><td>{row.losses}</td></tr>)}</tbody></table></div><p className="apa-muted">Finish reasons recorded in {stats.finishKnown} of {stats.eightBallGames} 8-ball games.</p></>}
      <p className="apa-muted">Completed games for the selected player only. Match win rate excludes rotating sessions and includes ties as non-wins. Adjusted innings subtract that player's defenses from each game's innings, with a zero minimum. These are practice metrics, not APA skill ratings.</p>
    </section>
)}
    {show("nine") && !!stats.nineBallGames && <NineBallEfficiency stats={stats} />}
    {show("records") && !!stats.games && <PracticeRecords stats={stats} busy={busy} onOpenMatch={onOpenMatch} />}
    {show("performance") && !!stats.games && <PracticeConsistency stats={stats} />}
    {show("performance") && !!stats.games && <RollingTrends rolling={stats.rolling} rollingMatches={stats.rollingMatches} />}
    {show("eight") && !!stats.finishKnown && (
<section className="apa-card">
      <h2>8-ball finish analysis</h2>
      <p className="apa-muted">Wins and losses by recorded finish reason. Each bar shows its share of known finishes.</p>
      {stats.finishBreakdown.map(row => (
<div key={row.reason}>
        <p>{finishLabels[row.reason]} · {row.wins} wins / {row.losses} losses ({number((row.wins + row.losses) * 100 / stats.finishKnown, "%")})</p>
        <div className="apa-practice-bar" aria-hidden="true"><div style={{ width: (row.wins + row.losses) * 100 / stats.finishKnown + "%" }} /></div>
      </div>
))}
      <h3>Losses from own 8-ball errors</h3>
      <p>{ownErrors} of {knownLosses} losses with known finish reasons ({knownLosses ? number(ownErrors * 100 / knownLosses, "%") : "—"})</p>
      <p className="apa-muted">Includes scratches on the 8-ball, wrong pocket and early 8-ball. Unknown finishes are excluded from percentages.</p>
      {!!finishTrend.length && (
<><h3>Recent avoidable loss rate</h3><p className="apa-muted">Last 12 matches with known loss reasons, oldest to newest. Bars use a 0–100% scale.</p>
        {finishTrend.map(({ match, known, errors }) => (
<div className="apa-practice-trend" key={match.id}>
          <span>{match.played_on} · {matchTitle(match, selfName)}</span>
          <div className="apa-practice-bar" aria-hidden="true"><div style={{ width: errors * 100 / known + "%" }} /></div>
          <span>{errors}/{known} · {number(errors * 100 / known, "%")}</span>
        </div>
))}</>
)}
    </section>
)}
    {show("eight", "nine", "performance") && !!stats.games && <BreakDetails stats={stats} />}
    {show("opponents") && !!groups.size && (
<section className="apa-card">
      <h2>Head-to-head</h2>
      <p className="apa-muted">Rack streaks follow the selected filters in chronological order against each opponent; unrelated racks are skipped. 9-ball point differential is points earned minus points conceded, with no rate for opponents without 9-ball racks.</p>
      <div className="apa-stat-table-wrap" tabIndex={0} aria-label="Head-to-head results"><table className="apa-stat-table"><thead><tr>{["Opponent", "Matches W–L–T", "Games W–L", "Win %", "Avg. innings", "Current rack streak", "Longest rack W streak", "Longest rack L streak", "9-ball racks", "9-ball point differential", "9-ball differential / rack"].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead><tbody>
        {[...groups.values()].map(rival => {
          const s = practiceStatistics(matches, statPlayer, rival);
          return <tr key={opponentKey(rival)}><th scope="row">{displayName(rival, selfName)}</th><td>{s.matchWins}–{s.matchLosses}–{s.ties}</td><td>{s.wins}–{s.losses}</td><td>{number(s.gameWinRate, "%")}</td><td>{number(s.averageInnings)}</td><td>{Math.abs(s.consistency.currentStreak)} {s.consistency.currentStreak > 0 ? "W" : "L"}</td><td>{s.longest}</td><td>{s.consistency.longestLossStreak}</td><td>{s.nineBallGames}</td><td>{s.nineBallGames ? s.nineBallEfficiency.differential : "—"}</td><td>{number(s.nineBallEfficiency.differentialPerRack)}</td></tr>;
        })}
      </tbody></table></div>
    </section>
)}
    {show("performance") && <IndividualMatchTrends matches={matches} player={statPlayer} opponent={filter} selfName={selfName} />}
  </>
);
}
