import type { PracticeMatch, PracticeGame, PlayerSide } from "../types/practice";
import { opponentKey, gameOpponent, SELF } from "./practiceStatistics";

export function gameInterval(previous: PracticeGame | undefined, game: PracticeGame): number | null {
  if (!previous?.created_at || !game.created_at || previous.game_number + 1 !== game.game_number) return null;
  const seconds = (Date.parse(game.created_at) - Date.parse(previous.created_at)) / 1000;
  return Number.isFinite(seconds) && seconds > 0 ? seconds : null;
}

export function timingLabel(seconds: number | null): string {
  if (seconds === null) return "—";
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
      if (!rival || (opponent && opponentKey(rival) !== opponentKey(opponent))) return;
      eligible++;
      const interval = gameInterval(games[i - 1], game);
      if (interval !== null) {
        intervals.push(interval);
        const turns = game.innings * 2 + (game.half_inning ? 1 : 0) + 1;
        if (turns > 0) estimates.push(interval / turns);
      }
      const side: PlayerSide = opponentKey(game.player_name || match.player_name || SELF) === opponentKey(player) ? "player" : "opponent";
      const valid = (game.turn_durations || []).filter(turn => Number.isFinite(turn.seconds) && turn.seconds >= 0);
      const own = valid.filter(turn => turn.side === side).map(turn => turn.seconds);
      measured.push(...own);
      rivals.push(...valid.filter(turn => turn.side !== side).map(turn => turn.seconds));
      const mean = average(own);
      if (mean !== null) (game.winner === side ? wins : losses).push(mean);
    });
  }
  const metrics = (values: number[]) => <dl><dt>Samples</dt><dd>{values.length}</dd><dt>Average</dt><dd>{timingLabel(average(values))}</dd><dt>Median</dt><dd>{timingLabel(median(values))}</dd><dt>Shortest</dt><dd>{timingLabel(values.length ? Math.min(...values) : null)}</dd><dt>Longest</dt><dd>{timingLabel(values.length ? Math.max(...values) : null)}</dd></dl>;
  return <>
    <section className="apa-card"><h2>Historical game intervals</h2><p className="apa-muted">{intervals.length} of {eligible} games have a preceding completion timestamp. Intervals include racking and breaks; they are not measured playing time.</p>{metrics(intervals)}<p>Estimated average time per turn (both players): <strong>{timingLabel(average(estimates))}</strong></p></section>
    <section className="apa-card"><h2>Measured turn durations</h2>{metrics(measured)}<p>Opponent average: {timingLabel(average(rivals))} ({rivals.length} turns)</p></section>
    <section className="apa-card"><h2>Turn duration and success</h2><p>Average of per-game turn averages in wins: <strong>{timingLabel(average(wins))}</strong> ({wins.length} games)</p><p>In losses: <strong>{timingLabel(average(losses))}</strong> ({losses.length} games)</p><p className="apa-muted">Measured turns only. Partial timing coverage and longer successful runs can influence these comparisons.</p></section>
  </>;
}
