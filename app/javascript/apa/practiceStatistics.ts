import type { PracticeMatch, PracticeGame, PlayerSide, GameType, FinishReason } from "../types/practice.ts";
import { isInteger } from "../types/apa.ts";

type TrackedRack = PracticeGame & {
  match_id: number;
  played_on: string;
  game_type: GameType;
  lag_winner_name?: string | null;
  points_for: number;
  points_against: number;
};
type DatedRecord = { played_on: string; match_id: number };
type Milestone = { value: number; date: string; matchId: number };
type NumericField =
  | "innings"
  | "player_defensive_shots"
  | "opponent_defensive_shots"
  | "player_scratches"
  | "opponent_scratches"
  | "points_for"
  | "points_against";

const average = (total: number, count: number) => (count ? total / count : null);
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
  const nineBall = games.filter((game) => game.game_type === "nine_ball");
  const scratchGames = games.filter((game) => isInteger(game.player_scratches) && isInteger(game.opponent_scratches));
  const eightBall = games.filter((game) => game.game_type === "eight_ball");
  const finishBreakdown = (
    ["eight_made", "eight_scratch", "eight_wrong_pocket", "eight_early", "eight_on_break"] satisfies FinishReason[]
  ).map((reason) => ({
    reason,
    wins: eightBall.filter((game) => game.finish_reason === reason && game.winner === "player").length,
    losses: eightBall.filter((game) => game.finish_reason === reason && game.winner === "opponent").length,
  }));
  const wins = games.filter((game) => game.winner === "player");
  const losses = games.filter((game) => game.winner === "opponent");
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
  const rollingMatches = [5, 10, 25].map((size) => ({
    size,
    rows: completed
      .map((match, index) => {
        const start = Math.max(0, index + 1 - size);
        const window = matchResults.slice(start, index + 1);
        return {
          date: match.played_on,
          racks: window.length,
          winRate: average(window.filter((result) => result === "player").length * 100, window.length),
        };
      })
      .slice(-50),
  }));
  const matchWins = matchResults.filter((winner) => winner === "player").length;
  const matchLosses = matchResults.filter((winner) => winner === "opponent").length;
  const sum = (rows: readonly TrackedRack[], field: NumericField) =>
    rows.reduce((total, row) => total + Number(row[field]), 0);
  const adjusted = (field: "player_defensive_shots" | "opponent_defensive_shots") =>
    games.reduce((total, game) => total + Math.max(0, game.innings - game[field]), 0);
  let streak = 0;
  let longest = 0;
  games.forEach((game) => {
    streak = game.winner === "player" ? streak + 1 : 0;
    longest = Math.max(longest, streak);
  });
  const rolling = [10, 25, 50].map((size) => ({
    size,
    rows: games
      .map((game, index) => {
        const window = games.slice(Math.max(0, index + 1 - size), index + 1);
        const scratches = window.filter((row) => isInteger(row.player_scratches));
        const nine = window.filter((row) => row.game_type === "nine_ball" && row.innings > 0);
        return {
          date: game.played_on,
          racks: window.length,
          winRate: average(window.filter((row) => row.winner === "player").length * 100, window.length),
          innings: average(sum(window, "innings"), window.length),
          defenses: average(sum(window, "player_defensive_shots"), window.length),
          scratches: average(sum(scratches, "player_scratches"), scratches.length),
          scratchRacks: scratches.length,
          pointsPerInning: average(sum(nine, "points_for"), sum(nine, "innings")),
          nineRacks: nine.length,
        };
      })
      .slice(-50),
  }));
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
  const daily = new Map<string, number>();
  let scratchStreak = 0;
  let longestScratchFree = 0;
  let matchStreak = 0;
  let longestMatchStreak = 0;
  for (const game of games) {
    daily.set(game.played_on, (daily.get(game.played_on) || 0) + 1);
    scratchStreak = game.player_scratches === 0 ? scratchStreak + 1 : 0;
    longestScratchFree = Math.max(longestScratchFree, scratchStreak);
  }
  for (const result of matchResults) {
    matchStreak = result === "player" ? matchStreak + 1 : 0;
    longestMatchStreak = Math.max(longestMatchStreak, matchStreak);
  }
  const eightWins = eightBall.filter((game) => game.winner === "player" && isInteger(game.innings));
  const efficiency = nineBall.filter((game) => game.innings > 0).map((game) => game.points_for / game.innings);
  const records = {
    longestMatchStreak,
    fewestWinningInnings: eightWins.length ? Math.min(...eightWins.map((game) => game.innings)) : null,
    mostPoints: nineBall.length ? Math.max(...nineBall.map((game) => game.points_for)) : null,
    bestPointsPerInning: efficiency.length ? Math.max(...efficiency) : null,
    longestScratchFree: games.some((game) => isInteger(game.player_scratches)) ? longestScratchFree : null,
    mostRacksPerDay: daily.size ? Math.max(...daily.values()) : null,
    eightOnBreak: eightBall.filter((game) => game.winner === "player" && game.finish_reason === "eight_on_break")
      .length,
  };
  const bestRack = <T extends DatedRecord>(
    rows: readonly T[],
    value: (row: T) => number,
    better: (a: number, b: number) => boolean,
  ) =>
    rows.reduce<Milestone | null>((best, row) => {
      const score = value(row);
      return best === null || better(score, best.value)
        ? { value: score, date: row.played_on, matchId: row.match_id }
        : best;
    }, null);
  // Record the rack or match that first achieved each best streak.
  const streakRecord = <T extends DatedRecord>(rows: readonly T[], qualifies: (row: T) => boolean) => {
    let count = 0;
    let best: Milestone | null = null;
    for (const row of rows) {
      count = qualifies(row) ? count + 1 : 0;
      if (count && (!best || count > best.value)) {
        best = { value: count, date: row.played_on, matchId: row.match_id };
      }
    }
    return best;
  };
  const dailyRecords = new Map<string, TrackedRack & { count: number }>();
  for (const game of games) {
    dailyRecords.set(game.played_on, { ...game, count: daily.get(game.played_on) ?? 0 });
  }
  const eligibleByMatch = new Map<number, TrackedRack[]>();
  for (const row of nineBall) {
    if (row.innings <= 0) {
      continue;
    }
    const eligible = eligibleByMatch.get(row.match_id) || [];
    eligible.push(row);
    eligibleByMatch.set(row.match_id, eligible);
  }
  const matchEfficiency = completed
    .filter((match) => match.game_type === "nine_ball")
    .flatMap((match) => {
      const eligible = eligibleByMatch.get(match.id) || [];
      return eligible.length
        ? [
            {
              played_on: match.played_on,
              match_id: match.id,
              rate: sum(eligible, "points_for") / sum(eligible, "innings"),
            },
          ]
        : [];
    });
  const bestMatchEfficiency = bestRack(
    matchEfficiency,
    (row) => row.rate,
    (a, b) => a > b,
  );
  const milestones = [
    {
      label: "Fewest innings in an 8-ball win",
      ...bestRack(
        eightWins,
        (row) => row.innings,
        (a, b) => a < b,
      ),
    },
    {
      label: "Most 9-ball points in a rack",
      ...bestRack(
        nineBall,
        (row) => row.points_for,
        (a, b) => a > b,
      ),
    },
    {
      label: "Best 9-ball points per inning",
      ...bestRack(
        nineBall.filter((row) => row.innings > 0),
        (row) => row.points_for / row.innings,
        (a, b) => a > b,
      ),
    },
    {
      label: "First recorded 8-ball on the break",
      ...bestRack(
        eightBall.filter((row) => row.winner === "player" && row.finish_reason === "eight_on_break"),
        () => 1,
        () => false,
      ),
    },
    { label: "Longest rack win streak", ...streakRecord(games, (row) => row.winner === "player") },
    {
      label: "Longest match win streak",
      ...streakRecord(
        completed.map((match, index) => ({
          played_on: match.played_on,
          match_id: match.id,
          result: matchResults[index],
        })),
        (row) => row.result === "player",
      ),
    },
    { label: "Longest scratch-free rack streak", ...streakRecord(games, (row) => row.player_scratches === 0) },
    {
      label: "Most racks in one day",
      ...bestRack(
        [...dailyRecords.values()],
        (row) => row.count,
        (a, b) => a > b,
      ),
    },
    { label: "Best match 9-ball points per inning", ...bestMatchEfficiency },
  ].filter((row): row is Milestone & { label: string } => Boolean(row.date));
  const breakSummary = (source: readonly TrackedRack[]) =>
    (["player", "opponent"] satisfies PlayerSide[]).map((side) => {
      const rows = source.filter((game) => game.breaker === side);
      const nine = rows.filter((game) => game.game_type === "nine_ball");
      const wins = rows.filter((game) => game.winner === "player").length;
      return {
        label: side === "player" ? "Breaking" : "Receiving",
        games: rows.length,
        wins,
        winRate: average(wins * 100, rows.length),
        averageInnings: average(sum(rows, "innings"), rows.length),
        nineGames: nine.length,
        pointsPerRack: average(sum(nine, "points_for"), nine.length),
      };
    });
  const breakResults = breakSummary(games);
  const breakByDiscipline = ["eight_ball", "nine_ball"].map((gameType) => ({
    gameType,
    rows: breakSummary(games.filter((game) => game.game_type === gameType)),
  }));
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
  const efficiencyFor = (nineBall: readonly TrackedRack[]) => {
    const eligible = nineBall.filter((game) => game.innings > 0);
    const points = sum(nineBall, "points_for");
    const against = sum(nineBall, "points_against");
    return {
      differential: points - against,
      differentialPerRack: average(points - against, nineBall.length),
      pointShare: average(points * 100, points + against),
      opponentPointsPerRack: average(against, nineBall.length),
      pointsPerInning: average(sum(eligible, "points_for"), sum(eligible, "innings")),
      opponentPointsPerInning: average(sum(eligible, "points_against"), sum(eligible, "innings")),
      eligibleRacks: eligible.length,
    };
  };
  return {
    rolling,
    rollingMatches,
    consistency,
    records: { ...records, bestMatchPointsPerInning: bestMatchEfficiency?.value ?? null },
    milestones,
    breakResults,
    breakByDiscipline,
    breakKnown: breakResults.reduce((total, row) => total + row.games, 0),
    breakAdvantage:
      breakResults[0].winRate !== null && breakResults[1].winRate !== null
        ? breakResults[0].winRate - breakResults[1].winRate
        : null,
    lagKnown: lags.length,
    lagWins,
    lagRate: average(lagWins * 100, lags.length),
    firstBreakKnown: firstBreaks.length,
    firstBreakWins,
    firstBreakRate: average(firstBreakWins * 100, firstBreaks.length),
    games: games.length,
    wins: wins.length,
    losses: losses.length,
    matches: completed.length,
    matchWins,
    matchLosses,
    ties: completed.length - matchWins - matchLosses,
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
    scratchGames: scratchGames.length,
    playerScratches: sum(scratchGames, "player_scratches"),
    opponentScratches: sum(scratchGames, "opponent_scratches"),
    playerScratchRate: average(sum(scratchGames, "player_scratches"), scratchGames.length),
    opponentScratchRate: average(sum(scratchGames, "opponent_scratches"), scratchGames.length),
    eightBallGames: eightBall.length,
    finishKnown: finishBreakdown.reduce((total, row) => total + row.wins + row.losses, 0),
    finishBreakdown,
    nineBallGames: nineBall.length,
    nineBallEfficiency: efficiencyFor(nineBall),
    nineBallByOutcome: ["player", "opponent"].map((winner) => {
      const rows = nineBall.filter((game) => game.winner === winner);
      return {
        label: winner === "player" ? "Wins" : "Losses",
        racks: rows.length,
        pointsPerRack: average(sum(rows, "points_for"), rows.length),
        ...efficiencyFor(rows),
      };
    }),
    pointsFor: sum(nineBall, "points_for"),
    pointsAgainst: sum(nineBall, "points_against"),
    pointsPerRack: average(sum(nineBall, "points_for"), nineBall.length),
    longest,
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
