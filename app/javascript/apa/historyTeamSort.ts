import type { HistoryTeam } from "../types/apa.ts";

export function sortHistoryTeams<T extends HistoryTeam>(teams: readonly T[], key = "session", direction = "desc") {
  const name = (a: T, b: T) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
  const session = (a: T, b: T) =>
    (Number(a.session_year) || 0) - (Number(b.session_year) || 0) ||
    Number(a.session_external_id) - Number(b.session_external_id);
  const sign = direction === "asc" ? 1 : -1;
  return [...teams].sort(
    (a, b) =>
      (key === "session" ? sign * session(a, b) || name(a, b) : sign * name(a, b) || session(b, a)) ||
      String(a.external_id).localeCompare(String(b.external_id)),
  );
}
