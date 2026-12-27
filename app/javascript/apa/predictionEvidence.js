export function predictionEvidence(prediction) {
  const d=prediction?.scoreDistribution;
  const n=d?.sampleSize||0,same=d?.sameLevelSampleSize||0;
  if (!n) return "No historical points evidence · Prior only";
  const details = [n+" results", same+" same-SL"];
  if (same<3) details.push("Low evidence");
  if (Number.isFinite(d.effectiveSampleSize)) details.push("effective N "+d.effectiveSampleSize.toFixed(1));
  if (Number.isInteger(d.directSampleSize)) details.push(d.directSampleSize+" direct same-SL");
  return details.join(" · ");
}
