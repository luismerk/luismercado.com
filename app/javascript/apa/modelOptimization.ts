import type { ModelConfiguration } from "./matchupBacktest.ts";

type OptimizationParameters = Pick<
  ModelConfiguration,
  "priorWeight" | "halfLifeDays" | "skillDistanceDecay" | "opponentWeight"
>;
type OptimizationAxis = keyof OptimizationParameters;
interface EvaluationEntry {
  model: ModelConfiguration;
  validation: { scoreLogLoss: number | null };
}
interface Evaluation<T extends EvaluationEntry> {
  models: T[];
  splitAt?: number;
}
function hasValidationScore<T extends EvaluationEntry>(
  entry: T,
): entry is T & { validation: { scoreLogLoss: number } } {
  return typeof entry.validation.scoreLogLoss === "number" && Number.isFinite(entry.validation.scoreLogLoss);
}

// Coordinate search: one pass over four parameter axes, then rank evaluated candidates.
// The evaluation callback may compute test metrics, but selection never reads them.
export function optimizeModels<T extends EvaluationEntry>(
  evaluate: (configurations: ModelConfiguration[]) => Evaluation<T> | null | undefined,
) {
  const defaults: OptimizationParameters = {
    priorWeight: 8,
    halfLifeDays: 365,
    skillDistanceDecay: null,
    opponentWeight: 1,
  };
  const axes: Record<OptimizationAxis, (number | null)[]> = {
    priorWeight: [2, 4, 8, 16, 32],
    halfLifeDays: [90, 180, 365, 730, null],
    skillDistanceDecay: [null, 0.25, 0.5, 0.75],
    opponentWeight: [0, 0.25, 0.5, 1, 2],
  };
  const cache = new Map<string, T & { validation: { scoreLogLoss: number } }>();
  const key = (c: OptimizationParameters) =>
    JSON.stringify([c.priorWeight, c.halfLifeDays, c.skillDistanceDecay, c.opponentWeight]);
  function run(configs: OptimizationParameters[]) {
    const unique = [...new Map(configs.map((c) => [key(c), c])).values()].filter((c) => !cache.has(key(c)));
    if (!unique.length) {
      return;
    }
    const result = evaluate(unique.map((c) => ({ ...c, twoSided: true, name: key(c) })));
    if (!result) {
      return;
    }
    for (const entry of result.models) {
      if (hasValidationScore(entry) && entry.model.twoSided) {
        cache.set(entry.model.name, entry);
      }
    }
  }
  const rank = () =>
    [...cache.values()].sort(
      (a, b) => a.validation.scoreLogLoss - b.validation.scoreLogLoss || a.model.name.localeCompare(b.model.name),
    );
  let current = defaults;
  for (const axis of ["priorWeight", "halfLifeDays", "skillDistanceDecay", "opponentWeight"] as const) {
    const values = axes[axis];
    run(values.map((value) => ({ ...current, [axis]: value })));
    const best = rank()[0];
    if (!best) {
      return null;
    }
    current = {
      priorWeight: best.model.priorWeight,
      halfLifeDays: best.model.halfLifeDays,
      skillDistanceDecay: best.model.skillDistanceDecay,
      opponentWeight: best.model.opponentWeight,
    };
  }
  const baseline = evaluate([{ name: "current", halfLifeDays: 365 }]);
  const ranked = rank();
  return {
    evaluated: ranked.length,
    ranked: ranked.slice(0, 10),
    current: baseline?.models.find((m) => m.model.name === "current"),
    splitAt: baseline?.splitAt,
  };
}
