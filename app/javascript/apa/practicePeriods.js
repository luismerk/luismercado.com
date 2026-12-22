export function raceFormat(match) {
  return match.player_race_to == null ? "open" : match.player_race_to === match.opponent_race_to ? "even" : "handicap";
}

export function comparisonPeriods(from, to, today) {
  const end = to || today;
  const shift = (date, days) => {
    const value = new Date(date + "T00:00:00Z");
    value.setUTCDate(value.getUTCDate() + days);
    return value.toISOString().slice(0, 10);
  };
  const start = from || shift(end, -29);
  if (start > end) return null;
  const length = Math.round((Date.parse(end) - Date.parse(start)) / 86400000) + 1;
  return { current: { from: start, to: end }, previous: { from: shift(start, -length), to: shift(start, -1) } };
}
