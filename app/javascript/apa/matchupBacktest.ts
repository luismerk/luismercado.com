import type { ScoreObservation, PredictionOptions, ScoreDistribution } from "../types/apa.ts";
import { isInteger, timestamp } from "../types/apa.ts";
import type { PairedLoss } from "./pairedBootstrap.ts";

export interface ModelConfiguration extends PredictionOptions {
  name: string;
  baseline?: boolean;
  twoSided?: boolean;
  production?: boolean;
}
export interface BacktestOptions {
  splitAt?: number;
  evaluationIds?: ReadonlySet<string>;
  configurations?: ModelConfiguration[];
}
export interface PlayerHistory {
  rows: readonly ScoreObservation[];
}
type LegalScore = ScoreObservation & { points: number; opponent_points: number };

import { predictMatchup } from "./matchupPrediction.ts";
import { predictTwoSided } from "./twoSidedPrediction.ts";
import { currentMatchupModel } from "./currentMatchupModel.ts";

const legal = (row: ScoreObservation): row is LegalScore =>
  isInteger(row.points) &&
  isInteger(row.opponent_points) &&
  [
    [3, 0],
    [2, 0],
    [2, 1],
    [1, 2],
    [0, 2],
    [0, 3],
  ].some(([a, b]) => a === row.points && b === row.opponent_points) &&
  row.won === row.points > row.opponent_points;
const skill = (n: unknown): n is number => isInteger(n) && n >= 2 && n <= 7;
const key = (row: ScoreObservation) =>
  row.match_external_id && row.match_position != null
    ? JSON.stringify([row.match_external_id, row.match_position])
    : row.external_id;
function metrics() {
  const losses: PairedLoss[] = [];
  return {
    losses,
    count: 0,
    brier: 0,
    logLoss: 0,
    scoreLogLoss: 0,
    pointsMAE: 0,
    exactScoreAccuracy: 0,
    bins: Array.from({ length: 10 }, () => ({ count: 0, predicted: 0, observed: 0 })),
  };
}
function record(m: ReturnType<typeof metrics>, d: ScoreDistribution, row: LegalScore) {
  const p = d.winProbability;
  const y = Number(row.won);
  const actual = d.outcomes.find((o) => o.points === row.points && o.opponentPoints === row.opponent_points);
  if (!actual) {
    throw new Error("Missing legal score outcome.");
  }
  const max = Math.max(...d.outcomes.map((o) => o.probability));
  const modes = d.outcomes.filter((o) => Math.abs(o.probability - max) < 1e-12);
  m.count++;
  m.brier += (p - y) ** 2;
  m.logLoss -= Math.log(Math.max(1e-15, y ? p : 1 - p));
  const loss = -Math.log(Math.max(1e-15, actual.probability));
  m.scoreLogLoss += loss;
  m.losses.push({ id: key(row), cluster: row.match_external_id, loss });
  m.pointsMAE +=
    (Math.abs(d.expectedPoints - row.points) + Math.abs(d.expectedOpponentPoints - row.opponent_points)) / 2;
  m.exactScoreAccuracy += modes.includes(actual) ? 1 / modes.length : 0;
  const bin = m.bins[Math.min(9, Math.floor(p * 10))];
  bin.count++;
  bin.predicted += p;
  bin.observed += y;
}
function finish(m: ReturnType<typeof metrics>) {
  const { count, bins, losses } = m;
  const average = (value: number) => (count ? value / count : null);
  return {
    count,
    losses,
    brier: average(m.brier),
    logLoss: average(m.logLoss),
    scoreLogLoss: average(m.scoreLogLoss),
    pointsMAE: average(m.pointsMAE),
    exactScoreAccuracy: average(m.exactScoreAccuracy),
    calibration: bins.map((b, i) => ({
      lower: i / 10,
      upper: (i + 1) / 10,
      count: b.count,
      predicted: b.count ? b.predicted / b.count : null,
      observed: b.count ? b.observed / b.count : null,
    })),
  };
}
// Input: verified player-perspective histories, grouped by stable player identity.
// Evaluate one perspective per official match position across all groups.
const defaultConfigurations: ModelConfiguration[] = [
  { name: "current", halfLifeDays: 365 },
  { name: "production", halfLifeDays: 365, production: true },
  { name: "no decay", halfLifeDays: null },
  { name: "90 days", halfLifeDays: 90 },
  { name: "180 days", halfLifeDays: 180 },
  { name: "730 days", halfLifeDays: 730 },
  { name: "two-sided", halfLifeDays: 365, twoSided: true },
  ...[2, 4, 16, 32].flatMap((priorWeight) => [
    { name: `prior ${priorWeight}`, halfLifeDays: 365, priorWeight },
    { name: `two-sided prior ${priorWeight}`, halfLifeDays: 365, priorWeight, twoSided: true },
  ]),
  ...[0.25, 0.5, 0.75].flatMap((skillDistanceDecay) => [
    { name: `distance ${skillDistanceDecay}`, halfLifeDays: 365, skillDistanceDecay },
    { name: `two-sided distance ${skillDistanceDecay}`, halfLifeDays: 365, skillDistanceDecay, twoSided: true },
  ]),
  ...[0, 0.25, 0.5, 2].map((opponentWeight) => ({
    name: `opponent weight ${opponentWeight}`,
    halfLifeDays: 365,
    twoSided: true,
    opponentWeight,
  })),
];

export function backtestMatchups(
  histories: readonly PlayerHistory[],
  { splitAt, evaluationIds, configurations = defaultConfigurations }: BacktestOptions = {},
) {
  assertCutoff(splitAt);
  validateConfigurations(configurations);
  const models: ModelConfiguration[] = [{ name: "neutral", baseline: true }, ...configurations];
  const results = models.map((model) => ({ model, validation: metrics(), test: metrics() }));
  const byAlias = indexByAlias(histories);
  const production = currentMatchupModel(
    Object.fromEntries(histories.map(({ rows }, index) => [String(index), { scores: [...rows] }])),
  );
  const seen = new Set();
  const exclusions = { missingPosition: 0, invalidDate: 0, invalidScore: 0, invalidSkill: 0, duplicate: 0 };
  for (const { rows } of histories) {
    for (const row of rows) {
      const time = timestamp(row.starts_at);
      const id = key(row);
      if (!row.match_external_id || row.match_position == null) {
        exclusions.missingPosition++;
        continue;
      }
      if (!Number.isFinite(time)) {
        exclusions.invalidDate++;
        continue;
      }
      if (!legal(row)) {
        exclusions.invalidScore++;
        continue;
      }
      if (!skill(row.skill_level) || !skill(row.opponent_skill_level)) {
        exclusions.invalidSkill++;
        continue;
      }
      if (seen.has(id)) {
        exclusions.duplicate++;
        continue;
      }
      seen.add(id);
      if (evaluationIds && !evaluationIds.has(id)) {
        continue;
      }
      const player = { skill_level: row.skill_level, alias_external_id: row.alias_external_id };
      const opponent = { skill_level: row.opponent_skill_level, alias_external_id: row.opponent_alias_external_id };
      evaluateModels({ results, rows, row, time, player, opponent, byAlias, splitAt, production });
    }
  }
  return {
    splitAt,
    skipped: Object.values(exclusions).reduce((a, b) => a + b, 0),
    exclusions,
    models: results.map(({ model, validation, test }) => ({
      model,
      validation: finish(validation),
      test: finish(test),
    })),
  };
}

function validateConfigurations(configurations: ModelConfiguration[]) {
  if (
    configurations.some(
      (c) => c.halfLifeDays !== null && (!Number.isFinite(c.halfLifeDays) || (c.halfLifeDays ?? 0) <= 0),
    )
  ) {
    throw new Error("Invalid half-life.");
  }
  if (
    configurations.some((c) => c.priorWeight !== undefined && (!Number.isFinite(c.priorWeight) || c.priorWeight <= 0))
  ) {
    throw new Error("Invalid prior weight.");
  }
  if (
    configurations.some(
      (c) =>
        c.skillDistanceDecay != null &&
        (!Number.isFinite(c.skillDistanceDecay) || c.skillDistanceDecay <= 0 || c.skillDistanceDecay > 1),
    )
  ) {
    throw new Error("Invalid skill distance decay.");
  }
  if (
    configurations.some((c) => c.opponentWeight != null && (!Number.isFinite(c.opponentWeight) || c.opponentWeight < 0))
  ) {
    throw new Error("Invalid opponent weight.");
  }
}

function evaluateModels({
  results,
  rows,
  row,
  time,
  player,
  opponent,
  byAlias,
  splitAt,
  production,
}: {
  results: { model: ModelConfiguration; validation: ReturnType<typeof metrics>; test: ReturnType<typeof metrics> }[];
  rows: readonly ScoreObservation[];
  row: LegalScore;
  time: number;
  player: { skill_level: number; alias_external_id?: string | null };
  opponent: { skill_level: number; alias_external_id?: string | null };
  byAlias: ReadonlyMap<string | null | undefined, Map<string, ScoreObservation>>;
  splitAt: number;
  production: ReturnType<typeof currentMatchupModel>;
}) {
  for (const result of results) {
    const options = {
      asOf: time,
      halfLifeDays: result.model.baseline ? null : result.model.halfLifeDays,
      priorWeight: result.model.priorWeight,
      skillDistanceDecay: result.model.skillDistanceDecay,
      opponentWeight: result.model.opponentWeight,
    };
    const opponentRows = [...(byAlias.get(opponent.alias_external_id)?.values() || [])];
    const prediction = result.model.production
      ? production(player, opponent, rows, opponentRows, time)
      : result.model.twoSided
      ? predictTwoSided(
          player,
          opponent,
          { ownRows: rows, opponentRows },
          options,
        )
      : predictMatchup(player, opponent, result.model.baseline ? [] : rows, options);
    if (!prediction) {
      throw new Error("Unable to predict a validated matchup.");
    }
    const d = prediction.scoreDistribution;
    record(time < splitAt ? result.validation : result.test, d, row);
  }
}

function indexByAlias(histories: readonly PlayerHistory[]) {
  const byAlias = new Map<string | null | undefined, Map<string, ScoreObservation>>();
  for (const { rows } of histories) {
    for (const row of rows) {
      if (row.alias_external_id) {
        const entries = byAlias.get(row.alias_external_id) ?? new Map<string, ScoreObservation>();
        entries.set(key(row), row);
        byAlias.set(row.alias_external_id, entries);
      }
    }
  }
  return byAlias;
}

function assertCutoff(splitAt: unknown): asserts splitAt is number {
  if (typeof splitAt !== "number" || !Number.isFinite(splitAt)) {
    throw new Error("A chronological validation/test cutoff is required.");
  }
}
