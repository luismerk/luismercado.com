import type { SkillPlayer, PlanningPlayer, PlayerId } from "../types/apa.ts";
import { isInteger } from "../types/apa.ts";

export interface Lineup<Id extends PlayerId = PlayerId> {
  player_ids: Id[];
  total_skill: number;
  seniors: number;
  remaining_skill: number;
}

export function planningPlayer<T extends SkillPlayer>(player: T) {
  return player.skill_level == null || player.skill_level === 0
    ? { ...player, skill_level: 3, provisional_skill: true }
    : player;
}
export function skillLabel(player: SkillPlayer) {
  return player.provisional_skill ? "3*" : (player.skill_level ?? "?");
}

export function knownSkill<T extends SkillPlayer>(player: T): player is T & { skill_level: number } {
  return isInteger(player.skill_level) && player.skill_level >= 2 && player.skill_level <= 7;
}

export function lineupCombinations<Id extends PlayerId>(
  players: readonly (PlanningPlayer & { id: Id })[],
): Lineup<Id>[] {
  if (players.length > 8) {
    return [];
  }
  const eligible = players.map(planningPlayer).filter(knownSkill);
  const results: Lineup<Id>[] = [];
  function visit(start: number, selected: (PlanningPlayer & { id: Id; skill_level: number })[]) {
    if (selected.length === 5) {
      const total_skill = selected.reduce((sum, player) => sum + player.skill_level, 0);
      const seniors = selected.filter((player) => player.skill_level >= 6).length;
      if (total_skill <= 23 && seniors <= 2) {
        results.push({
          player_ids: selected.map((player) => player.id),
          total_skill,
          seniors,
          remaining_skill: 23 - total_skill,
        });
      }
      return;
    }
    for (let i = start; i < eligible.length; i++) {
      visit(i + 1, [...selected, eligible[i]]);
    }
  }
  visit(0, []);
  return results.sort((a, b) => b.total_skill - a.total_skill);
}

export function filterLineups<Id extends PlayerId>(
  players: readonly (PlanningPlayer & { id: Id })[],
  unavailable: readonly Id[] = [],
  required: readonly Id[] = [],
) {
  return lineupCombinations(players).filter(
    (lineup) =>
      lineup.player_ids.every((id) => !unavailable.includes(id)) &&
      required.every((id) => lineup.player_ids.includes(id)),
  );
}
