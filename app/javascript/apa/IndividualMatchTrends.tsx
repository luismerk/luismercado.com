import { useState } from "react";
import type { PracticeMatch } from "../types/practice";
import { individualMatchTrends } from "./practiceStatistics";
import { choice, number, matchTitle } from "./practicePresentation";
import type { practiceStatistics } from "./practiceStatistics";
type PracticeStats = ReturnType<typeof practiceStatistics>;
type IndividualMatchTrendsProps = {
  matches: PracticeMatch[];
  player: string;
  opponent: string;
  selfName: string;
};

type Metric = "gameWinRate" | "matchWinRate" | "innings" | "defenses" | "scratches" | "points";

function metricDetail(metric: Metric, stats: PracticeStats): string {
  switch (metric) {
    case "scratches":
      return " · " + stats.scratchGames + " tracked";
    case "points":
      return " · " + stats.nineBallEfficiency.eligibleRacks + " eligible 9-ball racks";
    case "matchWinRate":
      if (!stats.matches) {
        return " · No qualifying completed result";
      }
      if (stats.matchWins) {
        return " · Win";
      }
      return stats.ties ? " · Tie" : " · Loss";
    default:
      return "";
  }
}

export function IndividualMatchTrends({ matches, player, opponent, selfName }: IndividualMatchTrendsProps) {
  const [metric, setMetric] = useState<Metric>("gameWinRate");
  const [limit, setLimit] = useState(25);
  const metrics: Record<typeof metric, [string, string, (stats: PracticeStats) => number | null]> = {
    gameWinRate: ["Rack win rate", "%", (s) => s.gameWinRate],
    matchWinRate: ["Completed match result", "%", (s) => s.matchWinRate],
    innings: ["Innings per rack", "", (s) => s.averageInnings],
    defenses: ["Defenses per rack", "", (s) => s.playerDefenseRate],
    scratches: ["Scratches per tracked rack", "", (s) => s.playerScratchRate],
    points: ["9-ball points per inning", "", (s) => s.nineBallEfficiency.pointsPerInning],
  };
  const [label, suffix, valueFor] = metrics[metric];
  const rows = individualMatchTrends(matches, player, opponent).slice(-limit);
  const max = suffix === "%" ? 100 : Math.max(1, ...rows.map((row) => valueFor(row.stats) ?? 0));
  return (
    <section className="apa-card">
      <h2>Individual match performance</h2>
      <label>
        Metric
        <select
          value={metric}
          onChange={(e) =>
            setMetric(
              choice(
                e.target.value,
                ["gameWinRate", "matchWinRate", "innings", "defenses", "scratches", "points"],
                metric,
              ),
            )
          }
        >
          {Object.entries(metrics).map(([key, item]) => (
            <option key={key} value={key}>
              {item[0]}
            </option>
          ))}
        </select>
      </label>
      <label>
        Recent sessions
        <select value={limit} onChange={(e) => setLimit(Number(e.target.value))}>
          {[10, 25, 50].map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </label>
      <p className="apa-muted">
        Last {rows.length} qualifying sessions, oldest to newest. {label} uses a shared 0–{number(max, suffix)} scale.
        In-progress and rotating sessions can contribute rack metrics but not completed match results.
      </p>
      {!rows.length && <p>No qualifying sessions.</p>}
      {rows.map(({ match, stats: s }) => {
        const value = valueFor(s);
        return (
          <div className="apa-practice-trend" key={match.id}>
            <span>
              {match.played_on} · {matchTitle(match, selfName)} · {match.finished ? "Completed" : "In progress"}
            </span>
            {value != null && (
              <div className="apa-practice-bar" aria-hidden="true">
                <div style={{ width: (value / max) * 100 + "%" }} />
              </div>
            )}
            <span>
              {number(value, suffix)} · {s.wins}–{s.losses} racks · {s.games} recorded{metricDetail(metric, s)}
            </span>
          </div>
        );
      })}
    </section>
  );
}
