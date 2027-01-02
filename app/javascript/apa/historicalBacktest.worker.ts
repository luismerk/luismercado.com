import type { EvidenceMap, SnapshotTeam } from "../types/apa";
import { evaluateSnapshot } from "./backtestEvidence";
import { optimizeModels } from "./modelOptimization";

self.onmessage = (event: MessageEvent<{ teams: SnapshotTeam[]; history: EvidenceMap; optimizing?: boolean }>) => {
  try {
    const { teams, history, optimizing } = event.data;
    if (optimizing) {
      self.postMessage({
        optimized: optimizeModels((configurations) => evaluateSnapshot(teams, history, { configurations })),
      });
    } else {
      self.postMessage({ result: evaluateSnapshot(teams, history) });
    }
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : String(error) });
  }
};
