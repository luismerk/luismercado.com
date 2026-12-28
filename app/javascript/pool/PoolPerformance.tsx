import type { PracticeListResponse } from "../types/practice.ts";
import { SELF, practiceStatistics } from "../apa/practiceStatistics";
import { RollingTrends, ConsistencyDetails, BreakDetails } from "../apa/PracticeScreen";
import { NavLink } from "react-router-dom";

export function PerformanceOverview({
  classification,
  setClassification,
  data,
  stats,
  percent,
  streak,
}: {
  classification: string;
  setClassification: (value: string, related?: Record<string, string>) => void;
  data: PracticeListResponse;
  stats: ReturnType<typeof practiceStatistics>;
  percent: (value: number | null | undefined) => string;
  streak: number;
}) {
  return (
    <section className="apa-card">
      <h2>Performance overview</h2>
      <label>
        Classification{" "}
        <select value={classification} onChange={(event) => setClassification(event.target.value)}>
          <option value="">All matches</option>
          <option value="practice">Practice</option>
          <option value="competitive">Competitive</option>
        </select>
      </label>
      <p className="apa-muted">All-time results for {data.practice_display_name || SELF}.</p>
      <div className="apa-metrics apa-practice-metrics">
        {[
          ["Completed matches", stats.matches],
          ["Match win rate", percent(stats.matchWinRate)],
          ["Racks played", stats.games],
          ["Rack win rate", percent(stats.gameWinRate)],
          ["Current rack streak", streak ? Math.abs(streak) + (streak > 0 ? " W" : " L") : "—"],
        ].map(([label, value]) => (
          <div className="apa-card" key={label}>
            <strong>{value}</strong>
            <span>{label}</span>
          </div>
        ))}
      </div>
      <NavLink className="apa-link" to="/analytics">
        View analytics
      </NavLink>
    </section>
  );
}

export function PlayerHeadToHead({
  discipline,
  setDiscipline,
  opponents,
  display,
  percent,
  matchup,
  setRival,
  selected,
  number,
  classification,
}: {
  discipline: string;
  setDiscipline: (value: string, related?: Record<string, string>) => void;
  opponents: OpponentPerformance[];
  display: (name: string) => string;
  percent: (value: number | null | undefined) => string;
  matchup: OpponentPerformance | undefined;
  setRival: (value: string, related?: Record<string, string>) => void;
  selected: string;
  number: (value: number | null | undefined) => string;
  classification: string;
}) {
  return (
    <section className="apa-card">
      <h2>Head-to-head</h2>
      <label>
        Game type{" "}
        <select
          value={discipline}
          onChange={(event) => {
            setDiscipline(event.target.value, { opponent: "" });
          }}
        >
          <option value="">All games</option>
          <option value="eight_ball">8-ball</option>
          <option value="nine_ball">9-ball</option>
        </select>
      </label>
      {!opponents.length && <p>No completed racks against tracked opponents.</p>}
      {opponents.map(({ name, result }) => (
        <div className="apa-practice-history" key={name}>
          <span>
            {display(name)}
            <small>
              {result.wins}–{result.losses} racks · {percent(result.gameWinRate)}
            </small>
          </span>
          <button
            type="button"
            className="apa-secondary"
            aria-pressed={matchup?.name === name}
            onClick={() => setRival(matchup?.name === name ? "" : name)}
          >
            Details
          </button>
        </div>
      ))}
      {matchup && (
        <PlayerRecentForm
          display={display}
          selected={selected}
          matchup={matchup}
          percent={percent}
          number={number}
          discipline={discipline}
          classification={classification}
        />
      )}
    </section>
  );
}

type OpponentPerformance = { name: string; result: ReturnType<typeof practiceStatistics> };

function PlayerRecentForm({
  display,
  selected,
  matchup,
  percent,
  number,
  discipline,
  classification,
}: {
  display: (name: string) => string;
  selected: string;
  matchup: OpponentPerformance;
  percent: (value: number | null | undefined) => string;
  number: (value: number | null | undefined) => string;
  discipline: string;
  classification: string;
}) {
  return (
    <div className="apa-card">
      <h2>
        {display(selected)} vs {display(matchup.name)}
      </h2>
      <div className="apa-metrics apa-practice-metrics">
        {[
          ["Match W–L–T", [matchup.result.matchWins, matchup.result.matchLosses, matchup.result.ties].join("–")],
          ["Match win rate", percent(matchup.result.matchWinRate)],
          ["Average innings", number(matchup.result.averageInnings)],
          ["Innings per win", number(matchup.result.inningsPerWin)],
          ["Defenses per rack", number(matchup.result.playerDefenseRate)],
          ["Scratches per tracked rack", number(matchup.result.playerScratchRate)],
          ["Breaking win rate", percent(matchup.result.breakResults[0].winRate)],
          ["Receiving win rate", percent(matchup.result.breakResults[1].winRate)],
          ["9-ball points per inning", number(matchup.result.nineBallEfficiency.pointsPerInning)],
        ].map(([label, value]) => (
          <div className="apa-card" key={label}>
            <strong>{value}</strong>
            <span>{label}</span>
          </div>
        ))}
      </div>
      <h2>Recent rack form</h2>
      <p className="apa-muted">Latest {Math.min(10, matchup.result.games)} racks against this opponent</p>
      <div className="pool-recent-form" aria-label="Recent rack results, oldest to newest">
        {matchup.result.consistency.recentResults.slice(-10).map((result, index) => (
          <span
            key={index}
            className={result === "W" ? "pool-form-win" : "pool-form-loss"}
            aria-label={result === "W" ? "Win" : "Loss"}
          >
            {result}
          </span>
        ))}
      </div>
      <ConsistencyDetails consistency={matchup.result.consistency} />
      <BreakDetails stats={matchup.result} />
      <RollingTrends
        key={JSON.stringify([selected, matchup.name, discipline, classification])}
        rolling={matchup.result.rolling}
        rollingMatches={matchup.result.rollingMatches}
      />
      <NavLink
        to={
          "/history?" +
          new URLSearchParams({
            player: selected,
            opponent: matchup.name,
            game: discipline,
            classification,
          }).toString()
        }
      >
        View head-to-head history
      </NavLink>
    </div>
  );
}
