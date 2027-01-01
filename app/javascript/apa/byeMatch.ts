import type { ScheduleMatch } from "../types/apa.ts";

export function isByeMatch(match: ScheduleMatch) {
  return [match.home, match.away].some((side) => side?.name?.trim().toLowerCase() === "bye");
}
