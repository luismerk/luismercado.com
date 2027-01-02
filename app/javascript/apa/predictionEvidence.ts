import type { ScoreDistribution } from "../types/apa.ts";
import { isInteger } from "../types/apa.ts";

type PredictionEvidenceInput = { scoreDistribution?: Partial<ScoreDistribution> | null };

export function predictionEvidence(prediction?: PredictionEvidenceInput | null) {
  const d = prediction?.scoreDistribution;
  const n = d?.sampleSize || 0;
  const same = d?.sameLevelSampleSize || 0;
  const prior = d?.historicalPrior;
  const priorLabel = prior
    ? `Skill-conditioned prior (${prior.exactSkillSampleSize} exact-SL population results)`
    : null;
  if (!n) {
    return ["No historical points evidence · Prior only", priorLabel].filter(Boolean).join(" · ");
  }
  const details = [n + " results", same + " same-SL"];
  if (isInteger(d?.ownSampleSize) && isInteger(d?.opponentSampleSize)) {
    details.push(`${d.ownSampleSize} own · ${d.opponentSampleSize} opponent`);
    if (!d.ownSampleSize) details.push("Opponent-only evidence");
  }
  if (same < 3) {
    details.push("Low evidence");
  }
  if (typeof d?.effectiveSampleSize === "number" && Number.isFinite(d.effectiveSampleSize)) {
    details.push("effective N " + d.effectiveSampleSize.toFixed(1));
  }
  if (isInteger(d?.directSampleSize)) {
    details.push(d.directSampleSize + " direct same-SL");
  }
  if (typeof d?.priorWeight === "number" && typeof d.evidenceWeight === "number") {
    const total = d.priorWeight + d.evidenceWeight;
    if (total > 0) details.push(`${Math.round((100 * d.priorWeight) / total)}% prior weight`);
  }
  if (priorLabel) details.push(priorLabel);
  return details.join(" · ");
}
