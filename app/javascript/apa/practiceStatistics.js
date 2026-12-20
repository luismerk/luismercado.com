const average = (total, count) => count ? total / count : null;

export function practiceStatistics(matches) {
  const ordered = [...matches].sort((a, b) => a.played_on.localeCompare(b.played_on) || a.id - b.id);
  const games = ordered.flatMap(match => match.games);
  const wins = games.filter(game => game.winner === "player");
  const losses = games.filter(game => game.winner === "opponent");
  const completed = ordered.filter(match => match.finished);
  const matchWins = completed.filter(match => match.winner === "player").length;
  const matchLosses = completed.filter(match => match.winner === "opponent").length;
  const sum = (rows, field) => rows.reduce((total, row) => total + row[field], 0);
  const adjusted = (field) => games.reduce((total, game) => total + Math.max(0, game.innings - game[field]), 0);
  let streak = 0, longest = 0;
  games.forEach(game => {
    streak = game.winner === "player" ? streak + 1 : 0;
    longest = Math.max(longest, streak);
  });
  return {
    games: games.length, wins: wins.length, losses: losses.length,
    matches: completed.length, matchWins, matchLosses, ties: completed.length - matchWins - matchLosses,
    gameWinRate: average(wins.length * 100, games.length),
    matchWinRate: average(matchWins * 100, completed.length),
    innings: sum(games, "innings"),
    averageInnings: average(sum(games, "innings"), games.length),
    inningsPerWin: average(sum(wins, "innings"), wins.length),
    inningsPerLoss: average(sum(losses, "innings"), losses.length),
    playerAdjusted: average(adjusted("player_defensive_shots"), games.length),
    opponentAdjusted: average(adjusted("opponent_defensive_shots"), games.length),
    playerDefense: sum(games, "player_defensive_shots"),
    opponentDefense: sum(games, "opponent_defensive_shots"),
    playerDefenseRate: average(sum(games, "player_defensive_shots"), games.length),
    opponentDefenseRate: average(sum(games, "opponent_defensive_shots"), games.length),
    longest
  };
}

export function opponentKey(name) {
  return name.trim().toLowerCase();
}
