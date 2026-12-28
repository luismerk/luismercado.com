import type { ScoreDistribution } from "../types/apa.ts";
import { isInteger } from "../types/apa.ts";

type PredictionEvidenceInput = { scoreDistribution?: Partial<ScoreDistribution> | null };

export function predictionEvidence(prediction?: PredictionEvidenceInput | null) {
  const d = prediction?.scoreDistribution;
  const n = d?.sampleSize || 0;
  const same = d?.sameLevelSampleSize || 0;
  if (!n) {
    return "No historical points evidence · Prior only";
  }
  const details = [n + " results", same + " same-SL"];
  if (same < 3) {
    details.push("Low evidence");
  }
  if (typeof d?.effectiveSampleSize === "number" && Number.isFinite(d.effectiveSampleSize)) {
    details.push("effective N " + d.effectiveSampleSize.toFixed(1));
  }
  if (isInteger(d?.directSampleSize)) {
    details.push(d.directSampleSize + " direct same-SL");
  }
  return details.join(" · ");
}
