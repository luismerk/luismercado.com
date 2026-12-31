import type { ScoreObservation, PredictionOptions } from "../types/apa.ts";
import type { PredictionPlayer } from "./matchupPrediction.ts";
import { isInteger, timestamp } from "../types/apa.ts";

import { predictMatchup } from "./matchupPrediction.ts";

// Pool independent historical match positions under a single prior.
// Reverse opponent observations into the focal player's perspective.
export function predictTwoSided(
  player: PredictionPlayer,
  opponent: PredictionPlayer,
  {
    ownRows,
    opponentRows,
  }: {
    ownRows: readonly ScoreObservation[] | null | undefined;
    opponentRows: readonly ScoreObservation[] | null | undefined;
  },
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
      if (!validObservation(row, options.asOf)) {
        continue;
      }
      const [ownSkill, otherSkill] = perspectiveSkills(row, reverse);
      if (
        !validPerspective(
          ownSkill,
          otherSkill,
          { playerSkill: player.skill_level, opponentSkill: opponent.skill_level },
          reverse,
        )
      ) {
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
      rows.push(reverse ? reverseObservation(row, player, opponent) : row);
    }
  }
  const prediction = predictMatchup(player, opponent, rows, { ...options, evidenceMultipliers: multipliers });
  if (!prediction) {
    return null;
  }
  const contributingMatches = prediction.contributingMatches.map((row) => ({
    ...row,
    evidencePerspective: multipliers.has(JSON.stringify([row.match_external_id, row.match_position]))
      ? ("opponent" as const)
      : ("own" as const),
  }));
  const opponentSampleSize = contributingMatches.filter((row) => row.evidencePerspective === "opponent").length;
  return {
    ...prediction,
    scoreDistribution: {
      ...prediction.scoreDistribution,
      ownSampleSize: prediction.scoreDistribution.sampleSize - opponentSampleSize,
      opponentSampleSize,
    },
    contributingMatches,
  };
}

function validObservation(row: ScoreObservation, asOf: PredictionOptions["asOf"]) {
  if (!row.match_external_id || row.match_position == null || !row.external_id) {
    return false;
  }
  const time = timestamp(row.starts_at);
  if (!Number.isFinite(time) || (asOf != null && time >= asOf)) {
    return false;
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
    return false;
  }
  return true;
}

function validPerspective(
  ownSkill: ScoreObservation["skill_level"],
  otherSkill: ScoreObservation["opponent_skill_level"],
  {
    playerSkill,
    opponentSkill,
  }: { playerSkill: PredictionPlayer["skill_level"]; opponentSkill: PredictionPlayer["skill_level"] },
  reverse: boolean,
) {
  if (ownSkill !== playerSkill || !isInteger(otherSkill) || otherSkill < 2 || otherSkill > 7) {
    return false;
  }
  // Opponent's record must be at the opponent's target skill.
  if (reverse && otherSkill !== opponentSkill) {
    return false;
  }
  return true;
}

function reverseObservation(row: ScoreObservation, player: PredictionPlayer, opponent: PredictionPlayer) {
  return {
    ...row,
    skill_level: row.opponent_skill_level,
    opponent_skill_level: row.skill_level,
    points: row.opponent_points,
    opponent_points: row.points,
    won: !row.won,
    opponent_alias_external_id:
      row.opponent_alias_external_id === player.alias_external_id && player.alias_external_id
        ? opponent.alias_external_id
        : null,
  };
}

function perspectiveSkills(row: ScoreObservation, reverse: boolean) {
  return reverse ? [row.opponent_skill_level, row.skill_level] : [row.skill_level, row.opponent_skill_level];
}
