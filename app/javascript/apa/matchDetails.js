export function matchScoreRows(evidence, teamId, matchId) {
  const rows = Object.values(evidence || {}).flatMap(group => group.scores || []).filter(row => row.match_external_id === matchId && row.team_external_id === teamId && Number.isInteger(row.match_position) && row.match_position >= 1 && row.match_position <= 5);
  return [...new Map(rows.map(row => [row.match_position,row])).values()].sort((a,b)=>a.match_position-b.match_position);
}
