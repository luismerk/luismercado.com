import type { ScoreObservation, PredictionOptions } from "../types/apa.ts";
import type { PredictionPlayer } from "./matchupPrediction.ts";
import { isInteger, timestamp } from "../types/apa.ts";

import { predictMatchup } from "./matchupPrediction.ts";

// Pool independent historical match positions under a single prior.
// Reverse opponent observations into the focal player's perspective.
export function predictTwoSided(
  player: PredictionPlayer,
  opponent: PredictionPlayer,
  ownRows: readonly ScoreObservation[] | null | undefined,
  opponentRows: readonly ScoreObservation[] | null | undefined,
  options: PredictionOptions = {},
) {
  const opponentWeight = options.opponentWeight ?? 1;
  if (!Number.isFinite(opponentWeight) || opponentWeight < 0) {
    return null;
  }
  const seen = new Set();
  const rows = [];
  const multipliers = new Map();
  for (const [source, reverse] of [
    [ownRows, false],
    [opponentRows, true],
  ] as const) {
    if (reverse && opponentWeight === 0) {
      continue;
    }
    for (const row of source || []) {
      if (!row.match_external_id || row.match_position == null || !row.external_id) {
        continue;
      }
      const time = timestamp(row.starts_at);
      if (!Number.isFinite(time) || (options.asOf != null && time >= options.asOf)) {
        continue;
      }
      if (
        ![
          [3, 0],
          [2, 0],
          [2, 1],
          [1, 2],
          [0, 2],
          [0, 3],
        ].some(([a, b]) => a === row.points && b === row.opponent_points) ||
        !isInteger(row.points) ||
        !isInteger(row.opponent_points) ||
        row.won !== row.points > row.opponent_points
      ) {
        continue;
      }
      const ownSkill = reverse ? row.opponent_skill_level : row.skill_level;
      const otherSkill = reverse ? row.skill_level : row.opponent_skill_level;
      if (ownSkill !== player.skill_level || !isInteger(otherSkill) || otherSkill < 2 || otherSkill > 7) {
        continue;
      }
      // Opponent's record must be at the opponent's target skill.
      if (reverse && otherSkill !== opponent.skill_level) {
        continue;
      }
      const key = JSON.stringify([row.match_external_id, row.match_position]);
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      if (reverse) {
        multipliers.set(key, opponentWeight);
      }
      rows.push(
        reverse
          ? {
              ...row,
              skill_level: ownSkill,
              opponent_skill_level: otherSkill,
              points: row.opponent_points,
              opponent_points: row.points,
              won: !row.won,
              opponent_alias_external_id:
                row.opponent_alias_external_id === player.alias_external_id && player.alias_external_id
                  ? opponent.alias_external_id
                  : null,
            }
          : row,
      );
    }
  }
  return predictMatchup(player, opponent, rows, { ...options, evidenceMultipliers: multipliers });
}
