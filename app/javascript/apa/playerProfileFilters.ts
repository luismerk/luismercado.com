import type { SessionContext, ScoreObservation } from "../types/apa.ts";

interface ProfileFilters {
  session?: string;
  team?: string;
  skill?: string;
  opponentSkill?: string;
}

export const profileSessionKey = (row: SessionContext) => String(row.session_external_id ?? row.session_name);
export const profileSessionLabel = (row: SessionContext) =>
  row.session_year && !String(row.session_name).includes(String(row.session_year))
    ? `${row.session_name} ${row.session_year}`
    : row.session_name;

export function filterProfileScores<T extends ScoreObservation>(
  rows: readonly T[],
  { session = "", team = "", skill = "", opponentSkill = "" }: ProfileFilters = {},
) {
  return rows.filter(
    (row) =>
      (!session || profileSessionKey(row) === session) &&
      (!team || String(row.team_external_id) === team) &&
      (!skill || String(row.skill_level) === skill) &&
      (!opponentSkill || String(row.opponent_skill_level) === opponentSkill),
  );
}
