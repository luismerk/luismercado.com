export function planningPlayer(player) {
  return player.skill_level == null ? {...player, skill_level: 3, provisional_skill: true} : player;
}
export function skillLabel(player) {
  return player.provisional_skill ? "3 (Provisional)" : (player.skill_level ?? "?");
}

export function knownSkill(player) {
  return Number.isInteger(player.skill_level) && player.skill_level >= 2 && player.skill_level <= 7;
}

export function lineupCombinations(players) {
  if (players.length > 8) return [];
  const eligible = players.map(planningPlayer).filter(knownSkill);
  const results = [];
  function visit(start, selected) {
    if (selected.length === 5) {
      const total_skill = selected.reduce((sum, player) => sum + player.skill_level, 0);
      const seniors = selected.filter(player => player.skill_level >= 6).length;
      if (total_skill <= 23 && seniors <= 2) results.push({ player_ids: selected.map(player => player.id), total_skill, seniors, remaining_skill: 23 - total_skill });
      return;
    }
    for (let i = start; i < eligible.length; i++) visit(i + 1, [...selected, eligible[i]]);
  }
  visit(0, []);
  return results.sort((a, b) => b.total_skill - a.total_skill);
}

export function filterLineups(players, unavailable = [], required = []) {
  return lineupCombinations(players).filter(lineup =>
    lineup.player_ids.every(id => !unavailable.includes(id)) && required.every(id => lineup.player_ids.includes(id))
  );
}
