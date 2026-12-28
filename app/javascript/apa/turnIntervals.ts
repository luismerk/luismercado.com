import type { PracticeGame } from "../types/practice";

export function gameInterval(
  previous: PracticeGame | undefined,
  game: PracticeGame,
  matchCreatedAt?: string,
): number | null {
  const consecutive = previous?.game_number === game.game_number - 1;
  const previousEnd = consecutive ? previous?.created_at : undefined;
  const start = game.game_number === 1 ? matchCreatedAt : previousEnd;
  if (!start || !game.created_at) {
    return null;
  }
  const seconds = (Date.parse(game.created_at) - Date.parse(start)) / 1000;
  return Number.isFinite(seconds) && seconds > 0 ? seconds : null;
}

export function timingLabel(seconds: number | null): string {
  if (seconds === null) {
    return "—";
  }
  const rounded = Math.round(seconds);
  return `${Math.floor(rounded / 60)}m ${rounded % 60}s`;
}
