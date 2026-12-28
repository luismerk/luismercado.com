import {
  type TrackedRack,
  average,
  rollingStats,
  rollingMatchStats,
  recordStats,
  breakStats,
  rackTotals,
  eightBallStats,
  nineBallStats,
} from "./practiceMetrics.ts";
import type { PracticeMatch, PracticeGame, PlayerSide } from "../types/practice.ts";

export const SELF = "Me";
export const opponentKey = (name: string) => name.trim().toLowerCase();
const same = (a: string, b: string) => opponentKey(a) === opponentKey(b);

export function playerNames(
  match: Pick<PracticeMatch, "player_name" | "opponent_name">,
  game: Pick<PracticeGame, "player_name" | "opponent_name"> = match,
): [string, string] {
  return [game.player_name ?? match.player_name ?? SELF, game.opponent_name ?? match.opponent_name];
}

export function participants(match: PracticeMatch) {
  return [
    ...new Map(
      [playerNames(match), ...match.games.map((game) => playerNames(match, game))]
        .flat()
        .map((name) => [opponentKey(name), name]),
    ).values(),
  ];
}

export function gameOpponent(match: PracticeMatch, game: PracticeGame, player: string) {
  const [first, second] = playerNames(match, game);
  if (same(first, player)) {
    return second;
  }
  if (same(second, player)) {
    return first;
  }
  return null;
}

export const pointCount = (order: string | null | undefined, digit: string) =>
  [...(order || "")].filter((point) => point === digit).length;

export function playerPoints(match: PracticeMatch, name: string) {
  return match.games.reduce((sum, game) => {
    if (!gameOpponent(match, game, name)) {
      return sum;
    }
    return sum + pointCount(game.point_order, same(playerNames(match, game)[0], name) ? "1" : "2");
  }, 0);
}

export function playerWins(match: PracticeMatch, name: string) {
  return match.games.filter((game) => same(playerNames(match, game)[game.winner === "player" ? 0 : 1], name)).length;
}

export function scratchHistoryVisibility(match: PracticeMatch) {
  const showScratches =
    match.track_scratches ||
    match.games.some((game) => game.player_scratches != null || game.opponent_scratches != null);
  const showMissingScratchLegend =
    showScratches && match.games.some((game) => game.player_scratches == null || game.opponent_scratches == null);
  return { showScratches: Boolean(showScratches), showMissingScratchLegend: Boolean(showMissingScratchLegend) };
}

function relativeBreaker(breaker: PracticeGame["breaker"], first: boolean): PlayerSide | null {
  if (breaker !== "player" && breaker !== "opponent") {
    return null;
  }
  return (breaker === "player") === first ? "player" : "opponent";
}
export function practiceStatistics(matches: readonly PracticeMatch[], player = SELF, opponent = "") {
  const ordered = [...matches].sort((a, b) => a.played_on.localeCompare(b.played_on) || a.id - b.id);
  const games = trackedRacks(ordered, player, opponent);
  const nineBall = games.filter((game) => game.game_type === "nine_ball");
  const eightBall = games.filter((game) => game.game_type === "eight_ball");
  const consistency = consistencyStats(games, ordered, player, opponent);
  const { completed, matchResults } = completedMatches(ordered, player, opponent);
  return {
    rolling: rollingStats(games),
    rollingMatches: rollingMatchStats(completed, matchResults),
    consistency,
    ...recordStats(games, completed, matchResults),
    ...breakStats(games),
    ...lagStats(games, player),
    ...rackTotals(games, completed, matchResults),
    ...eightBallStats(eightBall),
    ...nineBallStats(nineBall),
  };
}

// History includes rotating participants, including players in completed racks.
export function historyMatchesPlayer(match: PracticeMatch, player: string) {
  return participants(match).some((name) => opponentKey(name) === opponentKey(player));
}

export function individualMatchTrends(matches: readonly PracticeMatch[], player: string, opponent = "") {
  return [...matches]
    .sort((a, b) => a.played_on.localeCompare(b.played_on) || a.id - b.id)
    .map((match) => ({ match, stats: practiceStatistics([match], player, opponent) }))
    .filter((row) => row.stats.games);
}

function trackedRacks(ordered: readonly PracticeMatch[], player: string, opponent: string) {
  const games: TrackedRack[] = ordered.flatMap((match) =>
    match.games.flatMap((game) => {
      const rival = gameOpponent(match, game, player);
      if (!rival || (opponent && !same(rival, opponent))) {
        return [];
      }
      const first = same(playerNames(match, game)[0], player);
      return [
        {
          ...game,
          lag_winner_name: match.lag_winner_name,
          match_id: match.id,
          played_on: match.played_on,
          game_type: match.game_type,
          breaker: relativeBreaker(game.breaker, first),
          points_for: pointCount(game.point_order, first ? "1" : "2"),
          points_against: pointCount(game.point_order, first ? "2" : "1"),
          winner: (game.winner === "player") === first ? "player" : "opponent",
          player_defensive_shots: first ? game.player_defensive_shots : game.opponent_defensive_shots,
          opponent_defensive_shots: first ? game.opponent_defensive_shots : game.player_defensive_shots,
          player_scratches: first ? game.player_scratches : game.opponent_scratches,
          opponent_scratches: first ? game.opponent_scratches : game.player_scratches,
        },
      ];
    }),
  );
  return games;
}

function completedMatches(ordered: readonly PracticeMatch[], player: string, opponent: string) {
  // A rotating open session has game results, not an individual match result.
  const completed = ordered.filter((match) => {
    if (!match.finished || !match.games.length || match.mixed_players) {
      return false;
    }
    const [first, second] = playerNames(match, match.games[0]);
    const rival = gameOpponent(match, match.games[0], player);
    return (
      rival &&
      (!opponent || same(rival, opponent)) &&
      match.games.every((game) => {
        const [a, b] = playerNames(match, game);
        return same(first, a) && same(second, b);
      })
    );
  });
  const matchResults = completed.map((match) => {
    if (match.winner === "tie") {
      return "tie";
    }
    const first = same(playerNames(match, match.games[0])[0], player);
    return (match.winner === "player") === first ? "player" : "opponent";
  });
  return { completed, matchResults };
}

function consistencyStats(
  games: readonly TrackedRack[],
  ordered: readonly PracticeMatch[],
  player: string,
  opponent: string,
) {
  const recentResults = games.slice(-40).map((game) => (game.winner === "player" ? "W" : "L"));
  let currentStreak = 0;
  let longestLossStreak = 0;
  let lossStreak = 0;
  for (const game of games) {
    currentStreak = game.winner === "player" ? Math.max(0, currentStreak) + 1 : Math.min(0, currentStreak) - 1;
    lossStreak = game.winner === "opponent" ? lossStreak + 1 : 0;
    longestLossStreak = Math.max(longestLossStreak, lossStreak);
  }
  const progression = { early: { racks: 0, wins: 0 }, late: { racks: 0, wins: 0 }, sessions: 0 };
  for (const match of ordered) {
    if (!match.finished) {
      continue;
    }
    const eligible = match.games.filter((game) => {
      const rival = gameOpponent(match, game, player);
      return rival && (!opponent || same(rival, opponent));
    });
    const half = Math.floor(eligible.length / 2);
    if (!half) {
      continue;
    }
    progression.sessions++;
    for (const [key, rows] of [
      ["early", eligible.slice(0, half)],
      ["late", eligible.slice(-half)],
    ] as const) {
      progression[key].racks += rows.length;
      progression[key].wins += rows.filter((game) =>
        same(playerNames(match, game)[game.winner === "player" ? 0 : 1], player),
      ).length;
    }
  }
  const transitions = { afterWin: { racks: 0, wins: 0 }, afterLoss: { racks: 0, wins: 0 } };
  for (let index = 1; index < games.length; index++) {
    const row = transitions[games[index - 1].winner === "player" ? "afterWin" : "afterLoss"];
    row.racks++;
    if (games[index].winner === "player") {
      row.wins++;
    }
  }
  const recentForm = [5, 10, 20].map((size) => {
    const rows = games.slice(-size);
    const wins = rows.filter((game) => game.winner === "player").length;
    return { size, racks: rows.length, wins, winRate: average(wins * 100, rows.length) };
  });
  const consistency = { recentResults, currentStreak, longestLossStreak, progression, transitions, recentForm };
  return consistency;
}

function lagStats(games: readonly TrackedRack[], player: string) {
  const lags = games.filter((game): game is TrackedRack & { lag_winner_name: string } => {
    const lagWinner = game.lag_winner_name;
    return (
      game.game_number === 1 &&
      Boolean(
        lagWinner &&
        playerNames({ player_name: game.player_name, opponent_name: game.opponent_name ?? "" }).some((name) =>
          same(name, lagWinner),
        ),
      )
    );
  });
  const lagWins = lags.filter((game) => same(game.lag_winner_name, player)).length;
  const firstBreaks = games.filter((game) => game.game_number === 1 && game.breaker);
  const firstBreakWins = firstBreaks.filter((game) => game.breaker === "player").length;
  return {
    lagKnown: lags.length,
    lagWins,
    lagRate: average(lagWins * 100, lags.length),
    firstBreakKnown: firstBreaks.length,
    firstBreakWins,
    firstBreakRate: average(firstBreakWins * 100, firstBreaks.length),
  };
}
