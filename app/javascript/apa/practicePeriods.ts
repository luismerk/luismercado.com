import type { RaceTargets } from "../types/practice.ts";

export function raceFormat(match: RaceTargets) {
  if (match.player_race_to == null) {
    return "open";
  }
  return match.player_race_to === match.opponent_race_to ? "even" : "handicap";
}

export function comparisonPeriods(from: string | null | undefined, to: string | null | undefined, today: string) {
  const end = to || today;
  const shift = (date: string, days: number) => {
    const value = new Date(date + "T00:00:00Z");
    value.setUTCDate(value.getUTCDate() + days);
    return value.toISOString().slice(0, 10);
  };
  const start = from || shift(end, -29);
  if (start > end) {
    return null;
  }
  const length = Math.round((Date.parse(end) - Date.parse(start)) / 86400000) + 1;
  return { current: { from: start, to: end }, previous: { from: shift(start, -length), to: shift(start, -1) } };
}
