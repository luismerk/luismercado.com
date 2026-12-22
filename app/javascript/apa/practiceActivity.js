import { gameOpponent, opponentKey } from "./practiceStatistics.js";

export function activityDays(matches, player, opponent, start, end) {
  const counts = new Map();
  for (const match of matches) {
    const racks = match.games.filter(game => {
      const rival = gameOpponent(match, game, player);
      return rival && (!opponent || opponentKey(rival) === opponentKey(opponent));
    }).length;
    if (!racks) continue;
    const day = counts.get(match.played_on) || { racks: 0, matches: 0 };
    counts.set(match.played_on, { racks: day.racks + racks, matches: day.matches + 1 });
  }
  const days = [];
  const date = new Date(start + "T00:00:00Z");
  while (date.toISOString().slice(0, 10) <= end) {
    const key = date.toISOString().slice(0, 10);
    days.push({ date: key, weekday: date.getUTCDay(), ...(counts.get(key) || { racks: 0, matches: 0 }) });
    date.setUTCDate(date.getUTCDate() + 1);
  }
  return days;
}
