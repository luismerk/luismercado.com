// Do not interpret missing data as zero or combine independent roster observations.
export function playerMatchMetrics(player) {
  const played = player.matches_played;
  const won = player.matches_won;
  if (!Number.isInteger(played) || !Number.isInteger(won) || played < 0 || won < 0 || won > played) {
    return { played: null, won: null, lost: null, winRate: null };
  }
  return { played, won, lost: played - won, winRate: played > 0 ? 100 * won / played : null };
}

export function selectSnapshotTeam(teams, id) {
  return teams.find(team => team.external_id === id) || teams.find(team => team.in_latest_sync) || teams[0];
}

export function sortPlayers(players, field) {
  const value = player => field === "name" || field === "skill_level" ? player[field] : playerMatchMetrics(player)[field];
  return [...players].sort((a, b) => {
    const x = value(a), y = value(b);
    if (x == null && y != null) return 1;
    if (y == null && x != null) return -1;
    if (x != null && y != null) {
      const order = field === "name" ? String(x).localeCompare(String(y)) : y - x;
      if (order) return order;
    }
    return a.name.localeCompare(b.name);
  });
}
