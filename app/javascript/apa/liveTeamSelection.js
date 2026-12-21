// Only the selected team ID is retained as a navigation preference. Never
// store credentials, roster responses, or team lists here.
const key = "apa-last-viewed-team";

export function liveTeamLabel(team) {
  return `${team.name} · APA ID ${team.external_id}`;
}

export function selectLiveTeam(teams, preferredId) {
  return teams.find(team => team.external_id === preferredId)?.external_id || teams[0]?.external_id || "";
}

export function lastLiveTeam(storage) {
  try { return (storage ?? globalThis.sessionStorage)?.getItem(key) || ""; } catch { return ""; }
}

export function rememberLiveTeam(id, storage) {
  try {
    storage ??= globalThis.sessionStorage;
    if (id) storage?.setItem(key, id);
    else storage?.removeItem(key);
  } catch { /* Team selection still works without storage. */ }
}
