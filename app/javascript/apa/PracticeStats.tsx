import type { PracticeMatch } from "../types/practice";
import { finishLabels } from "./practiceFormHelpers";
import { IndividualMatchTrends } from "./IndividualMatchTrends";
import { EightBallFinishAnalysis } from "./EightBallFinishAnalysis";
import { PracticeHeadToHead } from "./PracticeHeadToHead";
import { BreakDetails } from "./BreakDetails";
import { PracticeConsistency } from "./PracticeConsistency";
import { PracticeRecords } from "./PracticeRecords";
import { NineBallEfficiency } from "./NineBallEfficiency";
import { RollingTrends } from "./RollingTrends";
import { number, displayName } from "./practicePresentation";
import { practiceStatistics } from "./practiceStatistics";

export type StatsCategory =
  "all" | "overview" | "performance" | "eight" | "nine" | "opponents" | "records" | "activity" | "timing";

type StatsProps = {
  matches: PracticeMatch[];
  statPlayer: string;
  filter: string;
  selfName: string;
  category?: StatsCategory;
  onOpenMatch: (id: number) => void;
  busy: boolean;
};

export function Stats({ matches, statPlayer, filter, selfName, category = "all", onOpenMatch, busy }: StatsProps) {
  const show = (...categories: StatsCategory[]) => category === "all" || categories.includes(category);
  const stats = practiceStatistics(matches, statPlayer, filter);
  const metrics = overviewMetrics(stats, show("nine"));
  return (
    <>
      {show("overview", "eight", "nine") && (
        <PracticeOverview statPlayer={statPlayer} selfName={selfName} metrics={metrics} stats={stats} />
      )}
      {show("nine") && !!stats.nineBallGames && <NineBallEfficiency stats={stats} />}
      {show("records") && !!stats.games && <PracticeRecords stats={stats} busy={busy} onOpenMatch={onOpenMatch} />}
      {show("performance") && !!stats.games && (
        <>
          <PracticeConsistency stats={stats} />
          <RollingTrends rolling={stats.rolling} rollingMatches={stats.rollingMatches} />
        </>
      )}
      {show("eight") && !!stats.finishKnown && (
        <EightBallFinishAnalysis
          matches={matches}
          stats={stats}
          statPlayer={statPlayer}
          filter={filter}
          selfName={selfName}
        />
      )}
      {show("eight", "nine", "performance") && !!stats.games && <BreakDetails stats={stats} />}
      {show("opponents") && (
        <PracticeHeadToHead matches={matches} statPlayer={statPlayer} filter={filter} selfName={selfName} />
      )}
      {show("performance") && (
        <IndividualMatchTrends matches={matches} player={statPlayer} opponent={filter} selfName={selfName} />
      )}
    </>
  );
}

function PracticeOverview({
  statPlayer,
  selfName,
  metrics,
  stats,
}: {
  statPlayer: string;
  selfName: string;
  metrics: [string, string | number][];
  stats: ReturnType<typeof practiceStatistics>;
}) {
  return (
    <section className="apa-card">
      <h2>{displayName(statPlayer, selfName)} practice statistics</h2>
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
          Scratch totals recorded in {stats.scratchGames} of {stats.games} games.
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
                {stats.finishBreakdown.map((row) => (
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
            Finish reasons recorded in {stats.finishKnown} of {stats.eightBallGames} 8-ball games.
          </p>
        </>
      )}
      <p className="apa-muted">
        Completed games for the selected player only. Match win rate excludes rotating sessions and includes ties as
        non-wins. Adjusted innings subtract that player's defenses from each game's innings, with a zero minimum. These
        are practice metrics, not APA skill ratings.
      </p>
    </section>
  );
}

function overviewMetrics(stats: ReturnType<typeof practiceStatistics>, showNine: boolean) {
  const metrics: [string, string | number][] = [
    ["Completed matches", stats.matches],
    ["Match record (W–L–T)", [stats.matchWins, stats.matchLosses, stats.ties].join("–")],
    ["Match win rate", number(stats.matchWinRate, "%")],
    ["Games played", stats.games],
    ["Game record (W–L)", stats.wins + "–" + stats.losses],
    ["Game win rate", number(stats.gameWinRate, "%")],
    ["Total innings", stats.innings],
    ["Avg. innings", number(stats.averageInnings)],
    ["Longest win streak", stats.longest],
    ["Avg. innings per win", number(stats.inningsPerWin)],
    ["Avg. innings per loss", number(stats.inningsPerLoss)],
    ["Player adjusted innings/game", number(stats.playerAdjusted)],
    ["Opponent adjusted innings/game", number(stats.opponentAdjusted)],
    ["Player defenses (total / game)", stats.playerDefense + " / " + number(stats.playerDefenseRate)],
    ["Opponent defenses (total / game)", stats.opponentDefense + " / " + number(stats.opponentDefenseRate)],
  ];
  if (stats.scratchGames) {
    metrics.push(
      ["Player scratches (total / tracked game)", stats.playerScratches + " / " + number(stats.playerScratchRate)],
      [
        "Opponent scratches (total / tracked game)",
        stats.opponentScratches + " / " + number(stats.opponentScratchRate),
      ],
    );
  }
  if (stats.nineBallGames) {
    metrics.push(
      ["9-ball points for", stats.pointsFor],
      ["9-ball points against", stats.pointsAgainst],
      ["9-ball points / rack", number(stats.pointsPerRack)],
    );
  }
  if (stats.nineBallGames && showNine) {
    const efficiency = stats.nineBallEfficiency;
    metrics.push(
      ["9-ball point differential", efficiency.differential],
      ["Differential / rack", number(efficiency.differentialPerRack)],
      ["Point share", number(efficiency.pointShare, "%")],
      ["Opponent points / rack", number(efficiency.opponentPointsPerRack)],
      ["Points / completed inning", number(efficiency.pointsPerInning)],
      ["Opponent points / completed inning", number(efficiency.opponentPointsPerInning)],
      ["Racks included in inning efficiency", efficiency.eligibleRacks + " / " + stats.nineBallGames],
    );
  }
  return metrics;
}
