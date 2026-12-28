import type { IdentifiedTeam } from "../types/apa.ts";

import { useState } from "react";
import { selectSnapshotTeam } from "./playerStatistics";

const key = "apa.selectedTeam";
export function useSnapshotTeam<T extends IdentifiedTeam & { in_latest_sync?: boolean }>(
  teams: readonly T[],
): [T | undefined, (next: string) => void] {
  const [id, setId] = useState(() => {
    try {
      return sessionStorage.getItem(key) || "";
    } catch {
      return "";
    }
  });
  function choose(next: string) {
    if (!teams.some((team) => team.external_id === next)) {
      return;
    }
    setId(next);
    try {
      sessionStorage.setItem(key, next);
    } catch {
      /* storage unavailable */
    }
  }
  return [selectSnapshotTeam(teams, id), choose];
}
