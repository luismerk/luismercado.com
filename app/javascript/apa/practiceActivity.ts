import type { PracticeMatch } from "../types/practice.ts";

interface ActivityCount {
  racks: number;
  matches: number;
  wins: number;
}
export interface ActivityDay extends ActivityCount {
  date: string;
  weekday: number;
}
interface ActivityMonth extends ActivityCount {
  month: string;
  from: string;
  to: string;
  days: number;
  activeDays: number;
}

import { gameOpponent, opponentKey, playerNames } from "./practiceStatistics.ts";

export function activityDays(
  matches: readonly PracticeMatch[],
  player: string,
  opponent: string,
  { start, end }: { start: string; end: string },
) {
  const counts = new Map<string, ActivityCount>();
  for (const match of matches) {
    const qualifying = match.games.filter((game) => {
      const rival = gameOpponent(match, game, player);
      return rival && (!opponent || opponentKey(rival) === opponentKey(opponent));
    });
    const racks = qualifying.length;
    const wins = qualifying.filter(
      (game) => opponentKey(playerNames(match, game)[game.winner === "player" ? 0 : 1]) === opponentKey(player),
    ).length;
    if (!racks) {
      continue;
    }
    const day = counts.get(match.played_on) || { racks: 0, matches: 0, wins: 0 };
    counts.set(match.played_on, { racks: day.racks + racks, matches: day.matches + 1, wins: day.wins + wins });
  }
  const days = [];
  const date = new Date(start + "T00:00:00Z");
  while (date.toISOString().slice(0, 10) <= end) {
    const key = date.toISOString().slice(0, 10);
    days.push({ date: key, weekday: date.getUTCDay(), ...(counts.get(key) || { racks: 0, matches: 0, wins: 0 }) });
    date.setUTCDate(date.getUTCDate() + 1);
  }
  return days;
}

export function activityMonths(days: readonly ActivityDay[]) {
  const months = new Map<string, ActivityMonth>();
  for (const day of days) {
    const month = day.date.slice(0, 7);
    const row = months.get(month) || {
      month,
      from: day.date,
      to: day.date,
      days: 0,
      activeDays: 0,
      racks: 0,
      wins: 0,
      matches: 0,
    };
    row.to = day.date;
    row.days++;
    row.activeDays += Number(day.racks > 0);
    row.racks += day.racks;
    row.wins += day.wins;
    row.matches += day.matches;
    months.set(month, row);
  }
  return [...months.values()].map((row) => ({
    ...row,
    winRate: row.racks ? (row.wins * 100) / row.racks : null,
    racksPerActiveDay: row.activeDays ? row.racks / row.activeDays : null,
  }));
}
