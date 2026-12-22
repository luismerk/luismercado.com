import { useState } from "react";
import { selectSnapshotTeam } from "./playerStatistics";

const key = "apa.selectedTeam";
export function useSnapshotTeam(teams) {
  const [id, setId] = useState(() => {
    try { return sessionStorage.getItem(key) || ""; } catch { return ""; }
  });
  function choose(next) {
    if (!teams.some(team => team.external_id === next)) return;
    setId(next);
    try { sessionStorage.setItem(key, next); } catch { /* storage unavailable */ }
  }
  return [selectSnapshotTeam(teams, id), choose];
}
