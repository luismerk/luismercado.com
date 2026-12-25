export function predictionEvidence(prediction) {
  const d=prediction?.scoreDistribution;
  const n=d?.sampleSize||0,same=d?.sameLevelSampleSize||0;
  return n ? n+" results · "+same+" same-SL"+(same<3?" · Low evidence":"") : "No historical points evidence · Prior only";
}
