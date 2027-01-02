import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";
import { evaluateSnapshot } from "../../app/javascript/apa/backtestEvidence";
import type { EvidenceMap, SnapshotTeam } from "../../app/javascript/types/apa";

// jsdom does not implement module workers; execute the same evaluation at the message boundary.
beforeEach(() => {
  vi.stubGlobal("Worker", class {
    onmessage?: (event: { data: unknown }) => void;
    postMessage({ teams, history }: { teams: SnapshotTeam[]; history: EvidenceMap }) {
      try {
        this.onmessage?.({ data: { result: evaluateSnapshot(teams, history) } });
      } catch (error) {
        this.onmessage?.({ data: { error: String(error) } });
      }
    }
    terminate() {}
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
