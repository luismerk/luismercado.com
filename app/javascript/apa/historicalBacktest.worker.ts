import type { EvidenceMap, SnapshotTeam } from "../types/apa";
import { evaluateSnapshot } from "./backtestEvidence";

self.onmessage = (event: MessageEvent<{ teams: SnapshotTeam[]; history: EvidenceMap }>) => {
  try {
    const result = evaluateSnapshot(event.data.teams, event.data.history);
    self.postMessage({ result });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : String(error) });
  }
};
