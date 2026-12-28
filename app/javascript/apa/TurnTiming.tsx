import type { PracticeMatch, PracticeGame, PlayerSide } from "../types/practice";
import "./turnTiming.css";
import { opponentKey, gameOpponent } from "./practiceStatistics";

export function gameInterval(previous: PracticeGame | undefined, game: PracticeGame, matchCreatedAt?: string): number | null {
  const start = game.game_number === 1 ? matchCreatedAt : previous?.game_number === game.game_number - 1 ? previous.created_at : undefined;
  if (!start || !game.created_at) {return null;}
  const seconds = (Date.parse(game.created_at) - Date.parse(start)) / 1000;
  return Number.isFinite(seconds) && seconds > 0 ? seconds : null;
}

export function timingLabel(seconds: number | null): string {
  if (seconds === null) {return "—";}
  const rounded = Math.round(seconds);
  return `${Math.floor(rounded / 60)}m ${rounded % 60}s`;
}

const average = (values: number[]) => values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.length ? (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2 : null;
};

export function TurnTiming({matches, player, opponent}: {matches: PracticeMatch[]; player: string; opponent: string}) {
  const intervals: number[] = [];
  const estimates: number[] = [];
  const measured: number[] = [];
  const rivals: number[] = [];
  const wins: number[] = [];
  const losses: number[] = [];
  let eligible = 0;
  for (const match of matches) {
    const games = [...match.games].sort((a, b) => a.game_number - b.game_number);
    games.forEach((game, i) => {
      const rival = gameOpponent(match, game, player);
      if (!rival || (opponent && opponentKey(rival) !== opponentKey(opponent))) {return;}
      eligible++;
      const interval = gameInterval(games[i - 1], game, match.created_at);
      if (interval !== null) {
        intervals.push(interval);
        const turns = game.innings * 2 + (game.half_inning ? 1 : 0) + 1;
        if (turns > 0) {estimates.push(interval / turns);}
      }
      const side: PlayerSide = opponentKey(game.player_name) === opponentKey(player) ? "player" : "opponent";
      const valid = (game.turn_durations || []).filter(turn => Number.isFinite(turn.seconds) && turn.seconds >= 0);
      const own = valid.filter(turn => turn.side === side).map(turn => turn.seconds);
      measured.push(...own);
      rivals.push(...valid.filter(turn => turn.side !== side).map(turn => turn.seconds));
      const mean = average(own);
      if (mean !== null) {(game.winner === side ? wins : losses).push(mean);}
    });
  }
  const metrics = (values: number[], sampleLabel: string) => (
<div className="apa-metrics apa-practice-metrics timing-metrics">
{[
    ["Average", timingLabel(average(values))], ["Median", timingLabel(median(values))],
    ["Shortest", timingLabel(values.length ? Math.min(...values) : null)], ["Longest", timingLabel(values.length ? Math.max(...values) : null)],
    [sampleLabel, String(values.length)]
  ].map(([label, value]) => (
<div className="apa-card" key={label}>
<strong>{value}</strong>
<span>{label}</span>
</div>
))}
</div>
);
  const comparison = (rows: {label: string; values: number[]; tone: string}[], unit: string) => {
    const max = Math.max(1, ...rows.map(row => average(row.values) ?? 0));
    return (
<div className="timing-comparison">
{rows.map(row => {
      const mean = average(row.values);
      return (
<div key={row.label} className="timing-row">
<div className="timing-row-label">
<span>
{row.label} 
{' '}
<small>
(
{row.values.length} 
{' '}
{unit}
)
</small>
</span>
<strong>{timingLabel(mean)}</strong>
</div>
<div className="timing-track" aria-hidden="true"><div className={`timing-fill timing-${row.tone}`} style={{width: `${mean === null ? 0 : mean / max * 100}%`}} /></div>
</div>
);
    })}
</div>
);
  };
  const buckets = [{label: "Under 30s", min: 0, max: 30}, {label: "30–59s", min: 30, max: 60}, {label: "1–2 min", min: 60, max: 120}, {label: "2+ min", min: 120, max: Infinity}];
  return (
<div className="timing-dashboard">
    <section className="apa-card timing-section">
<div className="timing-heading">
<h2>Measured turn durations</h2>
<span className="timing-tag">Recorded</span>
</div>
      {measured.length ? (
<>
{metrics(measured, "Recorded turns")}
<h3>Player comparison</h3>
{comparison([{label: "Selected player", values: measured, tone: "primary"}, {label: "Opponents", values: rivals, tone: "secondary"}], "turns")}
      <h3>Turn duration distribution</h3>
<div className="timing-comparison">
{buckets.map(bucket => {
        const count = measured.filter(value => value >= bucket.min && value < bucket.max).length;
        const percent = count / measured.length * 100;
        return (
<div className="timing-row" key={bucket.label}>
<div className="timing-row-label">
<span>{bucket.label}</span>
<strong>
{count}
{' '}
· 
{' '}
{percent.toFixed(0)}
%
</strong>
</div>
<div className="timing-track" aria-hidden="true"><div className="timing-fill timing-primary" style={{width: `${percent}%`}} /></div>
</div>
);
      })}
</div>
</>
) : (
<div className="timing-empty">
<strong>No measured turns yet</strong>
<p>Complete a game with turn tracking enabled to see actual player durations here. Older games may only have historical interval estimates.</p>
</div>
)}
    </section>
    <section className="apa-card timing-section">
<h2>Turn duration and success</h2>
<p className="apa-muted">Average of per-game turn averages, grouped by result.</p>
{wins.length || losses.length ? comparison([{label: "Games won", values: wins, tone: "win"}, {label: "Games lost", values: losses, tone: "loss"}], "games") : <div className="timing-empty">No measured game results to compare yet.</div>}
<p className="apa-muted">Partial timing coverage and longer successful runs can influence these comparisons.</p>
</section>
    <section className="apa-card timing-section">
<div className="timing-heading">
<h2>Historical game intervals</h2>
<span className="timing-tag">Estimated</span>
</div>
      {intervals.length ? (
<>
{metrics(intervals, "Game intervals")}
<div className="timing-highlight">
<span>Estimated average time per turn · both players</span>
<strong>{timingLabel(average(estimates))}</strong>
</div>
<div className="timing-row-label">
<span>Historical coverage</span>
<strong>
{intervals.length}
{' '}
/ 
{' '}
{eligible}
{' '}
games
</strong>
</div>
<div className="timing-track" aria-hidden="true"><div className="timing-fill timing-secondary" style={{width: `${eligible ? intervals.length / eligible * 100 : 0}%`}} /></div>
</>
) : <div className="timing-empty">No valid game interval timestamps in this selection.</div>}
      <p className="apa-muted">First-game intervals start at match creation; subsequent intervals start at the previous game completion. Intervals include setup, racking and breaks. They are not measured playing time.</p>
    </section>
  </div>
);
}
