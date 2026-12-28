import type { NamedTeam, ExternalId } from "../types/apa.ts";

// Only the selected team ID is retained as a navigation preference. Never
// store credentials, roster responses, or team lists here.
const key = "apa-last-viewed-team";

export function liveTeamLabel(team: NamedTeam) {
  return `${team.name} · APA ID ${team.external_id}`;
}

export function selectLiveTeam(teams: readonly NamedTeam[], preferredId: ExternalId | null | undefined) {
  return teams.find((team) => team.external_id === preferredId)?.external_id || teams[0]?.external_id || "";
}

export function lastLiveTeam(storage?: Pick<Storage, "getItem"> | null) {
  try {
    return (storage ?? globalThis.sessionStorage)?.getItem(key) || "";
  } catch {
    return "";
  }
}

export function rememberLiveTeam(
  id: ExternalId | null | undefined,
  storage?: Pick<Storage, "setItem" | "removeItem"> | null,
) {
  try {
    storage ??= globalThis.sessionStorage;
    if (id) {
      storage?.setItem(key, id);
    } else {
      storage?.removeItem(key);
    }
  } catch {
    /* Team selection still works without storage. */
  }
}
