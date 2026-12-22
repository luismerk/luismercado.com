import { knownSkill, lineupCombinations } from "./lineupCombinations.js";
import { playerMatchMetrics } from "./playerStatistics.js";

export function rosterSummary(team) {
  const players = team.players;
  const skills = players.filter(knownSkill);
  const stats = (team.player_statistics?.players || []).map(playerMatchMetrics).filter(row => row.played !== null);
  const played = stats.length ? stats.reduce((sum, row) => sum + row.played, 0) : null;
  const won = stats.length ? stats.reduce((sum, row) => sum + row.won, 0) : null;
  return {
    rosterSize: players.length, knownSkills: skills.length,
    averageSkill: skills.length ? skills.reduce((sum, player) => sum + player.skill_level, 0) / skills.length : null,
    lineups: players.length <= 8 && skills.length === players.length ? lineupCombinations(players.map((player, id) => ({ ...player, id }))).length : null,
    knownStats: stats.length, played, won, winRate: played > 0 ? 100 * won / played : null
  };
}
