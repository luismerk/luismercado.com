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
