import type { PlayerId, ScoreOutcome, ScoreDistribution } from "../types/apa.ts";
import type { Lineup } from "./lineupCombinations.ts";

export type ProjectionPrediction = {
  contributingMatches?: readonly {
    points?: number | null;
    opponent_points?: number | null;
    won?: boolean | null;
    weight: number;
    recency: number;
    evidencePerspective?: "own" | "opponent";
  }[];
  scoreDistribution?:
    | (Pick<ScoreDistribution, "outcomes"> &
        Partial<
          Pick<
            ScoreDistribution,
            | "sampleSize"
            | "sameLevelSampleSize"
            | "ownSampleSize"
            | "opponentSampleSize"
            | "historicalPrior"
            | "priorWeight"
            | "evidenceWeight"
          >
        >)
    | null;
};
export type PredictionMatrix = ReadonlyMap<PlayerId, ReadonlyMap<PlayerId, ProjectionPrediction | null>>;
type ScorePair = [number, number];
type ScoreSummary = ReturnType<typeof summarizeScores>;
type BestPairing = ScoreSummary & { opponentIds: PlayerId[]; score: number; opponentScore: number };
export type OptimalPairing = BestPairing & {
  coverage: number;
  sameLevelCoverage: number;
  ownCoverage: number;
  opponentCoverage: number;
};
const rankingKeys: Partial<
  Record<string, "margin" | "bestMargin" | "worstMargin" | "average" | "winProbability" | "avoidLoss">
> = {
  margin: "margin",
  upside: "bestMargin",
  safe: "worstMargin",
  points: "average",
  win: "winProbability",
  loss: "avoidLoss",
};

export const neutral = [
  [3, 0],
  [2, 0],
  [2, 1],
  [1, 2],
  [0, 2],
  [0, 3],
].map(([points, opponentPoints]) => ({ points, opponentPoints, probability: 1 / 6 }));
// Encode score pairs in a 16x16 grid (five matches, maximum 15 points).
export function convolveScores(distributions: readonly (readonly ScoreOutcome[])[]) {
  let current = new Float64Array(256);
  current[0] = 1;
  for (const outcomes of distributions) {
    const next = new Float64Array(256);
    for (let i = 0; i < 256; i++) {
      if (!current[i]) {
        continue;
      }
      for (const o of outcomes) {
        next[i + 16 * o.points + o.opponentPoints] += current[i] * o.probability;
      }
    }
    current = next;
  }
  return current;
}
export function summarizeScores(scores: Float64Array, scenarios: number) {
  let winProbability = 0;
  let tieProbability = 0;
  let lossProbability = 0;
  let mode = 0;
  let expectedPoints = 0;
  let expectedOpponentPoints = 0;
  for (let i = 0; i < 256; i++) {
    const p = scores[i] / scenarios;
    const a = i >> 4;
    const b = i & 15;
    if (a > b) {
      winProbability += p;
    } else if (a === b) {
      tieProbability += p;
    } else {
      lossProbability += p;
    }
    expectedPoints += a * p;
    expectedOpponentPoints += b * p;
    if (scores[i] > scores[mode]) {
      mode = i;
    }
  }
  const pointProbabilities = Array.from({ length: 16 }, (_, points) =>
    scores.slice(points * 16, points * 16 + 16).reduce((sum, value) => sum + value / scenarios, 0),
  );
  const mostLikelyScores: ScorePair[] = [];
  for (let i = 0; i < 256; i++) {
    if (scores[i] > 0 && Math.abs(scores[i] / scenarios - scores[mode] / scenarios) < 1e-12) {
      mostLikelyScores.push([i >> 4, i & 15]);
    }
  }
  return {
    pointProbabilities,
    winProbability,
    tieProbability,
    lossProbability,
    avoidLoss: 1 - lossProbability,
    mostLikelyScores,
    mostLikelyScore: [mode >> 4, mode & 15] satisfies ScorePair,
    mostLikelyProbability: scores[mode] / scenarios,
    expectedPoints,
    expectedOpponentPoints,
  };
}
// Legal opponent lineups receive empirical weights when reliable history exists; pairing orders stay uniform.
// Extremes are of expected scores, not actual outcome bounds.
export type ProjectedLineup<T extends Pick<Lineup, "player_ids" | "total_skill">> = T & {
  projection: ScoreSummary & {
    jointScoreProbabilities: number[];
    average: number;
    opponentAverage: number;
    margin: number;
    bestMargin: number;
    worstMargin: number;
    favorable: number;
    bestPairing: BestPairing | null;
    worstPairing: BestPairing | null;
    representativePairing: BestPairing | null;
    strategyPairing: BestPairing | null;
    optimalPairing: OptimalPairing | null;
    best: number;
    worst: number;
    scenarios: number;
    coverage: number;
    sameLevelCoverage: number;
    opponentWeightSource: "historical" | "uniform";
    opponentWeightSamples: number;
  };
};
export function projectLineups<T extends Pick<Lineup, "player_ids" | "total_skill">>(
  lineups: T[],
  opponentLineups: readonly Pick<Lineup, "player_ids">[],
  predictions: PredictionMatrix,
  strategy = "margin",
  weighting?: { weights: readonly number[]; source: "historical" | "uniform"; sampleSize: number },
): (T | ProjectedLineup<T>)[] {
  if (!opponentLineups.length) {
    return lineups;
  }
  const orders: { ids: PlayerId[]; weight: number }[] = [];
  const weights =
    weighting?.weights.length === opponentLineups.length &&
    weighting.weights.every((weight) => Number.isFinite(weight) && weight >= 0) &&
    Math.abs(weighting.weights.reduce((sum, weight) => sum + weight, 0) - 1) < 1e-8
      ? weighting.weights
      : opponentLineups.map(() => 1 / opponentLineups.length);
  let lineupWeight = 0;
  function permute(prefix: PlayerId[], rest: PlayerId[]) {
    if (!rest.length) {
      orders.push({ ids: prefix, weight: lineupWeight * opponentLineups.length });
      return;
    }
    rest.forEach((id, i) =>
      permute(
        [...prefix, id],
        rest.filter((_, j) => i !== j),
      ),
    );
  }
  opponentLineups.forEach((lineup, index) => {
    lineupWeight = weights[index];
    permute([], lineup.player_ids);
  });
  return lineups
    .map((lineup) => {
      let min = Infinity;
      let max = -Infinity;
      let total = 0;
      let opponentTotal = 0;
      let covered = 0;
      let sameLevelCovered = 0;
      let bestMargin = -Infinity;
      let worstMargin = Infinity;
      let favorable = 0;
      let bestPairing: BestPairing | null = null;
      let strategyPairing: BestPairing | null = null;
      let strategyValue = -Infinity;
      let optimalPairing: OptimalPairing | null = null;
      let worstPairing: BestPairing | null = null;
      const evaluated: { order: PlayerId[]; score: number; opponentScore: number; weight: number }[] = [];
      const scores = new Float64Array(256);
      for (const { ids: order, weight } of orders) {
        const distribution = convolveScores(
          lineup.player_ids.map((id, i) => predictions.get(id)?.get(order[i])?.scoreDistribution?.outcomes ?? neutral),
        );
        for (let i = 0; i < 256; i++) {
          scores[i] += distribution[i] * weight;
        }
        let score = 0;
        let opponentScore = 0;
        let pairingCovered = 0;
        let pairingSameLevel = 0;
        let pairingOwn = 0;
        let pairingOpponent = 0;
        lineup.player_ids.forEach((id, i) => {
          const p = predictions.get(id)?.get(order[i]);
          const outcomes = p?.scoreDistribution?.outcomes ?? neutral;
          score += outcomes.reduce((sum, o) => sum + o.points * o.probability, 0);
          opponentScore += outcomes.reduce((sum, o) => sum + o.opponentPoints * o.probability, 0);
          if ((p?.scoreDistribution?.ownSampleSize ?? 0) > 0) pairingOwn++;
          if ((p?.scoreDistribution?.opponentSampleSize ?? 0) > 0) pairingOpponent++;
          if ((p?.scoreDistribution?.sampleSize ?? 0) > 0) {
            pairingCovered++;
          }
          if ((p?.scoreDistribution?.sameLevelSampleSize ?? 0) > 0) {
            pairingSameLevel++;
          }
        });
        covered += pairingCovered * weight;
        sameLevelCovered += pairingSameLevel * weight;
        opponentTotal += opponentScore * weight;
        const margin = score - opponentScore;
        const summary = summarizeScores(distribution, 1);
        const pairing = { opponentIds: order, score, opponentScore, ...summary };
        if (margin > 1e-9) {
          favorable++;
        }
        if (margin > bestMargin) {
          bestMargin = margin;
          bestPairing = pairing;
        }
        if (margin < worstMargin) {
          worstMargin = margin;
          worstPairing = pairing;
        }
        const value = pairingStrategyValue(strategy, score, opponentScore, summary);
        if (value > strategyValue) {
          strategyValue = value;
          strategyPairing = pairing;
        }
        if (pairingCovered > 0) {
          const option = {
            ...pairing,
            coverage: pairingCovered / 5,
            sameLevelCoverage: pairingSameLevel / 5,
            ownCoverage: pairingOwn / 5,
            opponentCoverage: pairingOpponent / 5,
          };
          if (!optimalPairing || compareOptimalPairings(option, optimalPairing, strategy) > 0) {
            optimalPairing = option;
          }
        }
        evaluated.push({ order, score, opponentScore, weight });
        min = Math.min(min, score);
        max = Math.max(max, score);
        total += score * weight;
      }
      const average = total / orders.length;
      const opponentAverage = opponentTotal / orders.length;
      const distance = (p: (typeof evaluated)[number]) =>
        Math.abs(p.score - average) + Math.abs(p.opponentScore - opponentAverage);
      const representative = evaluated.reduce((a, b) => (distance(a) <= distance(b) ? a : b));
      const representativePairing = {
        opponentIds: representative.order,
        score: representative.score,
        opponentScore: representative.opponentScore,
        ...summarizeScores(
          convolveScores(
            lineup.player_ids.map(
              (id, i) => predictions.get(id)?.get(representative.order[i])?.scoreDistribution?.outcomes ?? neutral,
            ),
          ),
          1,
        ),
      };
      return {
        ...lineup,
        projection: {
          ...summarizeScores(scores, orders.length),
          jointScoreProbabilities: Array.from(scores, (weight) => weight / orders.length),
          average: total / orders.length,
          opponentAverage: opponentTotal / orders.length,
          margin: (total - opponentTotal) / orders.length,
          bestMargin,
          worstMargin,
          favorable,
          bestPairing,
          worstPairing,
          representativePairing,
          strategyPairing: strategy === "margin" ? representativePairing : strategyPairing,
          optimalPairing,
          best: max,
          worst: min,
          scenarios: orders.length,
          coverage: covered / (orders.length * 5),
          sameLevelCoverage: sameLevelCovered / (orders.length * 5),
          opponentWeightSource:
            weighting?.source === "historical" && weights === weighting.weights ? "historical" : "uniform",
          opponentWeightSamples:
            weighting?.source === "historical" && weights === weighting.weights ? weighting.sampleSize : 0,
        },
      };
    })
    .sort(
      (a, b) =>
        b.projection[rankingKeys[strategy] || "margin"] - a.projection[rankingKeys[strategy] || "margin"] ||
        b.projection.margin - a.projection.margin ||
        b.total_skill - a.total_skill,
    );
}

// Shared lineup recommendations: optimize the chosen five pairings, rather than the average
// across every possible opponent lineup/order. An entirely prior-only pairing
// is not a recommendation. For the safety strategy, select the lineup with the
// strongest worst-case margin, then show its best evidence-backed pairing.
function optimalValue(pairing: OptimalPairing, strategy: string) {
  return pairingStrategyValue(strategy === "safe" ? "margin" : strategy, pairing.score, pairing.opponentScore, pairing);
}

function compareOptimalPairings(a: OptimalPairing, b: OptimalPairing, strategy: string) {
  const difference = optimalValue(a, strategy) - optimalValue(b, strategy);
  if (Math.abs(difference) > 1e-10) {
    return difference;
  }
  const margin = a.score - a.opponentScore - (b.score - b.opponentScore);
  if (Math.abs(margin) > 1e-10) {
    return margin;
  }
  return a.coverage - b.coverage || a.sameLevelCoverage - b.sameLevelCoverage;
}

export function rankOptimalLineups<T extends Pick<Lineup, "player_ids" | "total_skill">>(
  lineups: readonly ProjectedLineup<T>[],
  strategy: string,
) {
  return lineups
    .filter((lineup) => lineup.projection.optimalPairing !== null)
    .sort((a, b) => {
      if (strategy === "safe") {
        const risk = b.projection.worstMargin - a.projection.worstMargin;
        if (Math.abs(risk) > 1e-10) {
          return risk;
        }
      }
      return (
        compareOptimalPairings(b.projection.optimalPairing!, a.projection.optimalPairing!, strategy) ||
        b.projection.margin - a.projection.margin ||
        b.total_skill - a.total_skill
      );
    });
}

// A score is an attainable integer outcome (or a tie between outcomes), not an expected value.
export function formatProjectedScore(mode: ScorePair | ScorePair[]) {
  const isMultiple = (value: ScorePair | ScorePair[]): value is ScorePair[] => Array.isArray(value[0]);
  const modes = isMultiple(mode) ? mode : [mode];
  if (
    !modes.length ||
    modes.some((pair) => pair.length !== 2 || pair.some((n) => !Number.isInteger(n) || n < 0 || n > 15))
  ) {
    return "Score unavailable";
  }
  return modes.map((pair) => pair.join(" – ")).join(" / ");
}

export function matchupSummary(prediction: ProjectionPrediction | null | undefined) {
  const outcomes = prediction?.scoreDistribution?.outcomes ?? neutral;
  const max = Math.max(...outcomes.map((o) => o.probability));
  const modes = outcomes.filter((o) => Math.abs(o.probability - max) < 1e-12);
  const own = outcomes.reduce((s, o) => s + o.points * o.probability, 0);
  const away = outcomes.reduce((s, o) => s + o.opponentPoints * o.probability, 0);
  const winProbability = outcomes.filter((o) => o.points > o.opponentPoints).reduce((s, o) => s + o.probability, 0);
  return {
    modes,
    own,
    away,
    margin: own - away,
    winProbability,
    tone: projectionTone(winProbability, 0.5, 0.005),
  };
}
export function projectionTone(value: number, baseline: number, tolerance: number) {
  if (Math.abs(value - baseline) < tolerance) {
    return "even";
  }
  return value > baseline ? "positive" : "negative";
}
export function formatMatchupScore(prediction: ProjectionPrediction | null | undefined) {
  const { modes } = matchupSummary(prediction);
  return modes.length === 6
    ? "No unique score"
    : formatProjectedScore(modes.map((o): ScorePair => [o.points, o.opponentPoints]));
}

export function compareMatchups(
  a: { p?: ProjectionPrediction | null; sameLevel: number },
  b: { p?: ProjectionPrediction | null; sameLevel: number },
) {
  const x = matchupSummary(a.p);
  const y = matchupSummary(b.p);
  return y.winProbability - x.winProbability || y.margin - x.margin || b.sameLevel - a.sameLevel;
}

/** Most probable individual outcome path conditional on a specific team score. */
export function conditionalScorePath(distributions: readonly (readonly ScoreOutcome[])[], target: ScorePair) {
  let states = new Map<number, { probability: number; outcomes: ScoreOutcome[] }>();
  states.set(0, { probability: 1, outcomes: [] });
  for (const distribution of distributions) {
    const next = new Map<number, { probability: number; outcomes: ScoreOutcome[] }>();
    for (const [key, state] of states) {
      for (const outcome of distribution) {
        const own = (key >> 4) + outcome.points;
        const away = (key & 15) + outcome.opponentPoints;
        if (own > target[0] || away > target[1] || outcome.probability <= 0) {
          continue;
        }
        const index = own * 16 + away;
        const probability = state.probability * outcome.probability;
        if (probability > (next.get(index)?.probability ?? 0)) {
          next.set(index, { probability, outcomes: [...state.outcomes, outcome] });
        }
      }
    }
    states = next;
  }
  return states.get(target[0] * 16 + target[1])?.outcomes ?? null;
}

function pairingStrategyValue(strategy: string, score: number, opponentScore: number, summary: ScoreSummary) {
  switch (strategy) {
    case "safe":
      return opponentScore - score;
    case "points":
      return score;
    case "win":
      return summary.winProbability;
    case "loss":
      return summary.avoidLoss;
    default:
      return score - opponentScore;
  }
}
