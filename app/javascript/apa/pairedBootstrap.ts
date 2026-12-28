export interface PairedLoss {
  id: string;
  cluster?: string | null;
  loss: number;
}
interface BootstrapOptions {
  replicates?: number;
  seed?: number;
}

// Positive differences favor the candidate. Resample whole official team matches.
export function pairedBootstrap(
  reference: readonly PairedLoss[],
  candidate: readonly PairedLoss[],
  { replicates = 2000, seed = 12345 }: BootstrapOptions = {},
) {
  if (reference.length !== candidate.length || !Number.isInteger(replicates) || replicates < 100) {
    return null;
  }
  const groups = clusterLosses(reference, candidate);
  if (!groups) {
    return null;
  }
  const clusters = [...groups.values()];
  if (clusters.length < 2) {
    return null;
  }
  let state = seed >>> 0;
  const random = () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const samples = [];
  for (let r = 0; r < replicates; r++) {
    let sum = 0;
    let count = 0;
    for (let j = 0; j < clusters.length; j++) {
      const g = clusters[Math.floor(random() * clusters.length)];
      sum += g.sum;
      count += g.count;
    }
    samples.push(sum / count);
  }
  samples.sort((a, b) => a - b);
  return {
    difference: clusters.reduce((s, g) => s + g.sum, 0) / reference.length,
    lower: samples[Math.floor(0.025 * (replicates - 1))],
    upper: samples[Math.ceil(0.975 * (replicates - 1))],
    clusters: clusters.length,
    count: reference.length,
  };
}

function clusterLosses(reference: readonly PairedLoss[], candidate: readonly PairedLoss[]) {
  const groups = new Map<PairedLoss["cluster"], { sum: number; count: number }>();
  for (let i = 0; i < reference.length; i++) {
    const a = reference[i];
    const b = candidate[i];
    if (a.id !== b.id || a.cluster !== b.cluster || !Number.isFinite(a.loss) || !Number.isFinite(b.loss)) {
      return null;
    }
    const g = groups.get(a.cluster) || { sum: 0, count: 0 };
    g.sum += a.loss - b.loss;
    g.count++;
    groups.set(a.cluster, g);
  }
  return groups;
}
