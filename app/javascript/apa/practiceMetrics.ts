import type { PracticeMatch, PracticeGame, PlayerSide, GameType, FinishReason } from "../types/practice.ts";
import { isInteger } from "../types/apa.ts";
export type TrackedRack = PracticeGame & {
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

export const average = (total: number, count: number) => (count ? total / count : null);

export const sum = (rows: readonly TrackedRack[], field: NumericField) =>
  rows.reduce((total, row) => total + Number(row[field]), 0);

type MatchResult = "player" | "opponent" | "tie";

export function rollingMatchStats(completed: readonly PracticeMatch[], matchResults: readonly MatchResult[]) {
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
  return rollingMatches;
}

export function rollingStats(games: readonly TrackedRack[]) {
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
  return rolling;
}

export function recordStats(
  games: readonly TrackedRack[],
  completed: readonly PracticeMatch[],
  matchResults: readonly MatchResult[],
) {
  const eightBall = games.filter((game) => game.game_type === "eight_ball");
  const nineBall = games.filter((game) => game.game_type === "nine_ball");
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
  const { milestones, bestMatchEfficiency } = recordMilestones({
    games,
    completed,
    matchResults,
    eightBall,
    nineBall,
    daily,
    eightWins,
  });
  return { records: { ...records, bestMatchPointsPerInning: bestMatchEfficiency?.value ?? null }, milestones };
}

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

function recordMilestones({
  games,
  completed,
  matchResults,
  eightBall,
  nineBall,
  daily,
  eightWins,
}: {
  games: readonly TrackedRack[];
  completed: readonly PracticeMatch[];
  matchResults: readonly MatchResult[];
  eightBall: readonly TrackedRack[];
  nineBall: readonly TrackedRack[];
  daily: ReadonlyMap<string, number>;
  eightWins: readonly TrackedRack[];
}) {
  const dailyRecords = new Map<string, TrackedRack & { count: number }>();
  for (const game of games) {
    dailyRecords.set(game.played_on, { ...game, count: daily.get(game.played_on) ?? 0 });
  }
  const matchEfficiency = eligibleMatchEfficiency(nineBall, completed);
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
  return { milestones, bestMatchEfficiency };
}

export function breakStats(games: readonly TrackedRack[]) {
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
  return {
    breakResults,
    breakByDiscipline,
    breakKnown: breakResults.reduce((total, row) => total + row.games, 0),
    breakAdvantage:
      breakResults[0].winRate !== null && breakResults[1].winRate !== null
        ? breakResults[0].winRate - breakResults[1].winRate
        : null,
  };
}

export function rackTotals(
  games: readonly TrackedRack[],
  completed: readonly PracticeMatch[],
  matchResults: readonly MatchResult[],
) {
  const wins = games.filter((game) => game.winner === "player");
  const losses = games.filter((game) => game.winner === "opponent");
  const scratchGames = games.filter((game) => isInteger(game.player_scratches) && isInteger(game.opponent_scratches));
  const adjusted = (field: "player_defensive_shots" | "opponent_defensive_shots") =>
    games.reduce((total, game) => total + Math.max(0, game.innings - game[field]), 0);
  const matchWins = matchResults.filter((winner) => winner === "player").length;
  const matchLosses = matchResults.filter((winner) => winner === "opponent").length;
  let streak = 0;
  let longest = 0;
  games.forEach((game) => {
    streak = game.winner === "player" ? streak + 1 : 0;
    longest = Math.max(longest, streak);
  });
  return {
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
    longest,
  };
}

export function eightBallStats(eightBall: readonly TrackedRack[]) {
  const finishBreakdown = (
    ["eight_made", "eight_scratch", "eight_wrong_pocket", "eight_early", "eight_on_break"] satisfies FinishReason[]
  ).map((reason) => ({
    reason,
    wins: eightBall.filter((game) => game.finish_reason === reason && game.winner === "player").length,
    losses: eightBall.filter((game) => game.finish_reason === reason && game.winner === "opponent").length,
  }));
  return {
    eightBallGames: eightBall.length,
    finishKnown: finishBreakdown.reduce((total, row) => total + row.wins + row.losses, 0),
    finishBreakdown,
  };
}

export function nineBallStats(nineBall: readonly TrackedRack[]) {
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
  };
}

function eligibleMatchEfficiency(nineBall: readonly TrackedRack[], completed: readonly PracticeMatch[]) {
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
  return matchEfficiency;
}
