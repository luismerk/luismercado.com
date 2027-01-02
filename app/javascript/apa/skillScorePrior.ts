import type { EvidenceMap, HistoricalScorePrior, ScoreObservation } from "../types/apa.ts";
import { isInteger, timestamp } from "../types/apa.ts";
import type { PredictionPlayer } from "./matchupPrediction.ts";
import { SCORE_PAIRS } from "./matchupPrediction.ts";

export const EMPIRICAL_PRIOR_WEIGHT = 16;
const GAP_SMOOTHING = 24;
const PAIR_SMOOTHING = 12;
const validSkill = (value: unknown): value is number => isInteger(value) && value >= 2 && value <= 7;

type Position = { aliases: [string, string]; skills: [number, number]; time: number; index: number };

function position(row: ScoreObservation): Position | null {
  const { alias_external_id: own, opponent_alias_external_id: other, skill_level: a, opponent_skill_level: b } = row;
  const time = timestamp(row.starts_at);
  if (!own || !other || own === other || !validSkill(a) || !validSkill(b) || !Number.isFinite(time)) {
    return null;
  }
  const index = SCORE_PAIRS.findIndex(([p, q]) => p === row.points && q === row.opponent_points && p > q === row.won);
  if (index < 0) return null;
  return own < other
    ? { aliases: [own, other], skills: [a, b], time, index }
    : { aliases: [other, own], skills: [b, a], time, index: 5 - index };
}

// Normalize official positions once, even when both perspectives are present.
// Conflicting positions are excluded rather than choosing a preferred version.
export function scorePriorPopulation(history: EvidenceMap = {}) {
  const positions = new Map<string, Position | null>();
  for (const entry of Object.values(history)) {
    for (const row of entry.scores || []) {
      if (!row.match_external_id || !isInteger(row.match_position) || row.match_position < 1) continue;
      const key = JSON.stringify([row.match_external_id, row.match_position]);
      const value = position(row);
      if (!value) continue;
      if (!positions.has(key)) positions.set(key, value);
      else if (JSON.stringify(positions.get(key)) !== JSON.stringify(value)) positions.set(key, null);
    }
  }
  const population = [...positions.values()].filter((value): value is Position => value !== null);
  const indexed = indexPopulation(population);
  return (player: PredictionPlayer, opponent: PredictionPlayer, asOf: number) =>
    historicalPrior(indexed, player, opponent, asOf);
}

const zeros = () => SCORE_PAIRS.map(() => 0);
const total = (values: number[]) => values.reduce((sum, value) => sum + value, 0);

type Bucket = { skills: [number, number]; index: number; times: number[]; participants: Map<string, number[]> };

function participantKeys(own: string, other: string) {
  return [JSON.stringify([own]), JSON.stringify([other]), JSON.stringify([own, other].sort())];
}

function indexPopulation(population: Position[]) {
  const buckets = new Map<string, Bucket>();
  for (const { aliases, skills, time, index } of population.sort((a, b) => a.time - b.time)) {
    const key = JSON.stringify([skills, index]);
    const bucket = buckets.get(key) ?? { skills, index, times: [], participants: new Map<string, number[]>() };
    bucket.times.push(time);
    for (const participant of participantKeys(...aliases)) {
      const times = bucket.participants.get(participant) ?? [];
      times.push(time);
      bucket.participants.set(participant, times);
    }
    buckets.set(key, bucket);
  }
  return [...buckets.values()];
}

function countBefore(times: readonly number[] = [], cutoff: number) {
  let low = 0;
  let high = times.length;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (times[mid] < cutoff) low = mid + 1;
    else high = mid;
  }
  return low;
}

function addOrientations(counts: number[], index: number, direct: boolean, reverse: boolean, count: number) {
  if (direct) counts[index] += reverse ? count / 2 : count;
  if (reverse) counts[5 - index] += direct ? count / 2 : count;
}

function smooth(counts: number[], prior: number[], weight: number) {
  const denominator = total(counts) + weight;
  return counts.map((count, index) => (count + prior[index] * weight) / denominator);
}

function historicalPrior(
  population: Bucket[],
  player: PredictionPlayer,
  opponent: PredictionPlayer,
  asOf: number,
): HistoricalScorePrior | null {
  const a = player.skill_level;
  const b = opponent.skill_level;
  const own = player.alias_external_id;
  const other = opponent.alias_external_id;
  if (!own || !other || own === other || !validSkill(a) || !validSkill(b) || !Number.isFinite(asOf)) return null;
  const pooled = zeros();
  const gap = zeros();
  const pair = zeros();
  const [ownKey, otherKey, pairKey] = participantKeys(own, other);
  for (const { skills: [x, y], index, times, participants } of population) {
    const count =
      countBefore(times, asOf) -
      countBefore(participants.get(ownKey), asOf) -
      countBefore(participants.get(otherKey), asOf) +
      countBefore(participants.get(pairKey), asOf);
    if (!count) continue;
    addOrientations(pooled, index, true, true, count);
    addOrientations(gap, index, x - y === a - b, y - x === a - b, count);
    addOrientations(pair, index, x === a && y === b, x === b && y === a, count);
  }
  const populationSampleSize = total(pooled);
  if (!populationSampleSize) return null;
  const base = pooled.map((count) => (count + 1) / (populationSampleSize + SCORE_PAIRS.length));
  const gapPrior = smooth(gap, base, GAP_SMOOTHING);
  return {
    probabilities: smooth(pair, gapPrior, PAIR_SMOOTHING),
    populationSampleSize,
    skillGapSampleSize: total(gap),
    exactSkillSampleSize: total(pair),
  };
}
