import type { PracticeMatch, PlayerSide } from "../types/practice";
import { opponentKey, gameOpponent } from "./practiceStatistics";
import { gameInterval } from "./turnIntervals";

export const average = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null);

export function collectTurnTiming(matches: PracticeMatch[], player: string, opponent: string) {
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
      if (!rival || (opponent && opponentKey(rival) !== opponentKey(opponent))) {
        return;
      }
      eligible++;
      const interval = gameInterval(games[i - 1], game, match.created_at);
      if (interval !== null) {
        intervals.push(interval);
        const turns = game.innings * 2 + (game.half_inning ? 1 : 0) + 1;
        if (turns > 0) {
          estimates.push(interval / turns);
        }
      }
      const side: PlayerSide = opponentKey(game.player_name) === opponentKey(player) ? "player" : "opponent";
      const valid = (game.turn_durations || []).filter((turn) => Number.isFinite(turn.seconds) && turn.seconds >= 0);
      const own = valid.filter((turn) => turn.side === side).map((turn) => turn.seconds);
      measured.push(...own);
      rivals.push(...valid.filter((turn) => turn.side !== side).map((turn) => turn.seconds));
      const mean = average(own);
      if (mean !== null) {
        (game.winner === side ? wins : losses).push(mean);
      }
    });
  }
  return { intervals, estimates, measured, rivals, wins, losses, eligible };
}
