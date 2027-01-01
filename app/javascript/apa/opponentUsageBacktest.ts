import type { EvidenceMap, ScoreObservation } from "../types/apa.ts";
import { historicalOpponentAppearances, opponentLineupWeights } from "./opponentLineupWeights.ts";
import { teamReplayEvidence } from "./teamReplayEvidence.ts";

export type OpponentUsageBacktest = {
  count: number;
  uniformLoss: number | null;
  historicalLoss: number | null;
  uniformBrier: number | null;
  historicalBrier: number | null;
  historicalSamples: number;
};

/**
 * Chronological held-out lineup validation. Never train on the target match or later rows.
 * Compare the exact observed five-player set against a uniform distribution on all current
 * legal combinations; no inference of order or captain decisions.
 */
export function backtestOpponentUsage(
  history: EvidenceMap,
  rosterByTeam: ReadonlyMap<string, readonly { id: number; alias_external_id: string }[]>,
  now = Date.now(),
): OpponentUsageBacktest {
  const evidence = teamReplayEvidence(history, now);
  const appearances = historicalOpponentAppearances([], evidence.normalized);
  let count = 0;
  let historicalSamples = 0;
  let uniformLoss = 0;
  let historicalLoss = 0;
  let uniformBrier = 0;
  let historicalBrier = 0;
  for (const match of evidence.complete) {
    const sides = [
      [match.positions[0].team_external_id, match.positions.map((row) => row.alias_external_id)],
      [match.positions[0].opponent_team_external_id, match.positions.map((row) => row.opponent_alias_external_id)],
    ] as const;
    for (const [team, played] of sides) {
      const roster = rosterByTeam.get(team);
      if (!roster || roster.length < 5 || roster.length > 8) continue;
      const playedAliases = new Set<string>(played);
      if (playedAliases.size !== 5) continue;
      const combinations = combinationsOfFive(roster);
      const target = combinations.findIndex((lineup) => lineup.player_ids.every((id) =>
        playedAliases.has(roster[id].alias_external_id)));
      if (target < 0) continue;
      const usage = opponentLineupWeights(combinations, roster, appearances, team, match.time);
      if (!usage.sampleSize) continue;
      const baseline = 1 / combinations.length;
      const modeled = usage.weights[target];
      uniformLoss -= Math.log(Math.max(baseline, 1e-15));
      historicalLoss -= Math.log(Math.max(modeled, 1e-15));
      uniformBrier += brierUniform(combinations.length);
      historicalBrier += usage.weights.reduce((total, p, i) => total + (p - Number(i === target)) ** 2, 0);
      count++;
      historicalSamples += usage.sampleSize;
    }
  }
  return {
    count,
    uniformLoss: count ? uniformLoss / count : null,
    historicalLoss: count ? historicalLoss / count : null,
    uniformBrier: count ? uniformBrier / count : null,
    historicalBrier: count ? historicalBrier / count : null,
    historicalSamples,
  };
}

function brierUniform(n: number) {
  return 1 - 1 / n;
}

function combinationsOfFive(roster: readonly { id: number; alias_external_id: string }[]) {
  const result: { player_ids: number[] }[] = [];
  function visit(start: number, ids: number[]) {
    if (ids.length === 5) {
      result.push({ player_ids: ids });
      return;
    }
    for (let i = start; i < roster.length; i++) visit(i + 1, [...ids, roster[i].id]);
  }
  visit(0, []);
  return result;
}
