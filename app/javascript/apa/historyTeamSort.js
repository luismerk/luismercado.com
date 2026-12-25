export function sortHistoryTeams(teams, key = "session", direction = "desc") {
  const name = (a,b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
  const session = (a,b) => (Number(a.session_year)||0)-(Number(b.session_year)||0) || Number(a.session_external_id)-Number(b.session_external_id);
  const sign = direction === "asc" ? 1 : -1;
  return [...teams].sort((a,b) => (key === "session" ? sign*session(a,b)||name(a,b) : sign*name(a,b)||session(b,a)) || String(a.external_id).localeCompare(String(b.external_id)));
}
