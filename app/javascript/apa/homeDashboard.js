export function dashboardResults(team) {
  const id = team.external_id;
  const matches = (team.schedule?.matches || []).filter(match => match.status === "COMPLETED" && match.scored === true && [match.scores?.home, match.scores?.away].every(n => Number.isInteger(n) && n >= 0) && match.home && match.away && (match.home.external_id === id || match.away.external_id === id));
  return matches.map(match => {
    const home = match.home.external_id === id;
    const points = match.scores[home ? "home" : "away"];
    const against = match.scores[home ? "away" : "home"];
    return { ...match, points, against, opponent: (home ? match.away : match.home).name, outcome: points > against ? "W" : points < against ? "L" : "T" };
  }).sort((a,b) => (Date.parse(b.starts_at) || 0) - (Date.parse(a.starts_at) || 0));
}

export function dashboardContributions(team, evidence) {
  const rows = Object.values(evidence || {}).flatMap(group => group.scores || []).filter(row => row.team_external_id === team.external_id && row.alias_external_id && typeof row.won === "boolean" && Number.isInteger(row.points) && row.points >= 0 && row.points <= 3);
  return (team.players || []).map(player => {
    const unique = new Map(rows.filter(row => player.alias_external_id && row.alias_external_id === player.alias_external_id).map(row => [row.external_id, row]));
    const results = [...unique.values()].sort((a,b) => (Date.parse(b.starts_at) || 0) - (Date.parse(a.starts_at) || 0));
    return { ...player, played: results.length, wins: results.filter(row => row.won).length, points: results.reduce((sum,row) => sum + row.points,0), form: results.slice(0,5).map(row => row.won ? "W" : "L") };
  });
}
