import type { PracticeMatch, PracticeGame, PlayerSide, MatchWinner } from "../../app/javascript/types/practice.ts";
import assert from "node:assert/strict";
import test from "node:test";
import { individualMatchTrends, practiceStatistics, opponentKey, scratchHistoryVisibility } from "../../app/javascript/apa/practiceStatistics.ts";

let gameId = 0;
const game = (winner: PlayerSide, innings: number, player_defensive_shots: number, opponent_defensive_shots: number): PracticeGame =>
  ({ id: ++gameId, game_number: gameId, winner, innings, player_defensive_shots, opponent_defensive_shots, player_name: "Me", opponent_name: "Example" });

test("computes completed game and match statistics, including ties and unfinished matches", () => {
  const stats = practiceStatistics([
    { id: 2, played_on: "2026-12-20", game_type: "eight_ball", player_name: "Me", opponent_name: "Example", finished: false, games: [game("player", 2, 4, 0)] },
    { id: 1, played_on: "2026-12-19", game_type: "eight_ball", player_name: "Me", opponent_name: "Example", finished: true, winner: "tie", games: [
      game("opponent", 6, 2, 1), game("player", 4, 1, 2)
    ] },
    { id: 3, played_on: "2026-12-21", game_type: "eight_ball", player_name: "Me", opponent_name: "Example", finished: true, winner: "player", games: [game("player", 0, 0, 0)] }
  ]);
  assert.equal(stats.matches, 2);
  assert.equal(stats.matchWinRate, 50);
  assert.equal(stats.ties, 1);
  assert.equal(stats.games, 4);
  assert.equal(stats.gameWinRate, 75);
  assert.equal(stats.averageInnings, 3);
  assert.equal(stats.inningsPerWin, 2);
  assert.equal(stats.inningsPerLoss, 6);
  assert.equal(stats.playerAdjusted, 1.75);
  assert.equal(stats.opponentAdjusted, 2.25);
  assert.equal(stats.playerDefense, 7);
  assert.equal(stats.playerDefenseRate, 1.75);
  assert.equal(stats.longest, 3);
});

test("empty data has undefined rates and name matching is case-insensitive", () => {
  const stats = practiceStatistics([]);
  assert.equal(stats.gameWinRate, null);
  assert.equal(stats.averageInnings, null);
  assert.equal(stats.matchWinRate, null);
  assert.equal(stats.longest, 0);
  assert.equal(opponentKey(" Example "), "example");
});

test("rotating sessions count each player's actual games in either slot, not slot totals", () => {
  const match: PracticeMatch = { id: 1, played_on: "2026-12-20", game_type: "eight_ball", finished: true, mixed_players: true, player_name: "Third", opponent_name: "Me", games: [
    { ...game("player", 3, 1, 0), opponent_name: "First" },
    { ...game("opponent", 5, 2, 3), player_name: "First", opponent_name: "Third" },
    { ...game("opponent", 4, 2, 1), player_name: "Third", opponent_name: "Me" }
  ] };
  const stats = practiceStatistics([match], "Me");
  assert.equal(stats.games, 2);
  assert.equal(stats.wins, 2);
  assert.equal(stats.playerDefense, 2);
  assert.equal(stats.opponentDefense, 2);
  assert.equal(stats.matches, 0);
  assert.equal(practiceStatistics([match], "First").games, 2);
  assert.equal(practiceStatistics([match], "Me", "Third").games, 1);
  assert.equal(practiceStatistics([match], "Me", "Third").playerDefense, 1);
});

test("fixed race statistics use the actual player, including slot two", () => {
  const match: PracticeMatch = { id: 1, played_on: "2026-12-20", game_type: "eight_ball", player_name: "Me", opponent_name: "Example", finished: true, winner: "opponent", games: [
    { ...game("opponent", 3, 1, 0), player_name: "First", opponent_name: "Me" }
  ] };
  const stats = practiceStatistics([match]);
  assert.equal(stats.matchWins, 1);
  assert.equal(stats.wins, 1);
  assert.equal(stats.playerDefense, 0);
});

test("9-ball points are credited to the actual player, even in the second slot", () => {
  const match: PracticeMatch = { id: 1, played_on: "2026-12-20", game_type: "nine_ball", player_name: "Me", opponent_name: "Example", finished: true, winner: "player", games: [
    { ...game("opponent", 3, 1, 0), player_name: "First", opponent_name: "Me", point_order: "112222" }
  ] };
  const stats = practiceStatistics([match], "Me");
  assert.equal(stats.pointsFor, 4);
  assert.equal(stats.pointsAgainst, 2);
  assert.equal(stats.pointsPerRack, 4);
  assert.equal(stats.nineBallGames, 1);
  assert.equal(stats.wins, 1);
  assert.equal(stats.matchLosses, 1);
});

test("scratch rates exclude untracked games and finishes follow the actual player", () => {
  const match: PracticeMatch = { id: 1, played_on: "2026-12-20", game_type: "eight_ball", player_name: "Me", opponent_name: "Example", games: [
    { ...game("player", 3, 0, 0), player_scratches: 0, opponent_scratches: 2, finish_reason: "eight_scratch" as const },
    { ...game("player", 3, 0, 0), player_name: "Third", opponent_name: "Me", player_scratches: 1, opponent_scratches: 3, finish_reason: "eight_on_break" as const },
    { ...game("opponent", 3, 0, 0), player_scratches: null, opponent_scratches: null }
  ] };
  const stats = practiceStatistics([match]);
  assert.equal(stats.scratchGames, 2);
  assert.equal(stats.playerScratches, 3);
  assert.equal(stats.opponentScratches, 3);
  assert.equal(stats.playerScratchRate, 1.5);
  assert.equal(stats.finishKnown, 2);
  assert.deepEqual(stats.finishBreakdown.find(row => row.reason === "eight_scratch"), { reason: "eight_scratch", wins: 1, losses: 0 });
  assert.deepEqual(stats.finishBreakdown.find(row => row.reason === "eight_on_break"), { reason: "eight_on_break", wins: 0, losses: 1 });
  assert.equal(practiceStatistics([match], "Me", "Third").playerScratches, 3);
  assert.equal(practiceStatistics([]).playerScratchRate, null);
});

test("accidental early eight results count as wins for the other player", () => {
  const match: PracticeMatch = { id: 1, played_on: "2026-12-20", game_type: "eight_ball", player_name: "Me", opponent_name: "Example", games: [
    { ...game("player", 0, 0, 0), finish_reason: "eight_early" as const },
    { ...game("opponent", 0, 0, 0), finish_reason: "eight_early" as const }
  ] };
  const stats = practiceStatistics([match]);
  assert.equal(stats.finishKnown, 2);
  assert.deepEqual(stats.finishBreakdown.find(row => row.reason === "eight_early"), { reason: "eight_early", wins: 1, losses: 1 });
});

test("scratch history shows the missing-count legend only when a displayed game is missing totals", () => {
  const recorded = { ...game("player", 0, 0, 0), player_scratches: 0, opponent_scratches: 2 };
  const unrecorded = { ...game("player", 0, 0, 0), player_scratches: null, opponent_scratches: null };
  const allRecorded = { showScratches: true, showMissingScratchLegend: false };
  const mixed = { showScratches: true, showMissingScratchLegend: true };
  assert.deepEqual(scratchHistoryVisibility({ id: 1, played_on: "2026-12-20", game_type: "eight_ball", player_name: "Me", opponent_name: "Example", track_scratches: true, games: [] }), allRecorded);
  assert.deepEqual(scratchHistoryVisibility({ id: 1, played_on: "2026-12-20", game_type: "eight_ball", player_name: "Me", opponent_name: "Example", track_scratches: true, games: [recorded] }), allRecorded);
  assert.deepEqual(scratchHistoryVisibility({ id: 1, played_on: "2026-12-20", game_type: "eight_ball", player_name: "Me", opponent_name: "Example", track_scratches: true, games: [recorded, unrecorded] }), mixed);
  assert.deepEqual(scratchHistoryVisibility({ id: 1, played_on: "2026-12-20", game_type: "eight_ball", player_name: "Me", opponent_name: "Example", track_scratches: true, games: [unrecorded] }), mixed);
  assert.deepEqual(scratchHistoryVisibility({ id: 1, played_on: "2026-12-20", game_type: "eight_ball", player_name: "Me", opponent_name: "Example", track_scratches: false, games: [recorded] }), allRecorded);
  assert.deepEqual(scratchHistoryVisibility({ id: 1, played_on: "2026-12-20", game_type: "eight_ball", player_name: "Me", opponent_name: "Example", track_scratches: false, games: [recorded, unrecorded] }), mixed);
  assert.deepEqual(scratchHistoryVisibility({ id: 1, played_on: "2026-12-20", game_type: "eight_ball", player_name: "Me", opponent_name: "Example", track_scratches: false, games: [unrecorded] }), { showScratches: false, showMissingScratchLegend: false });
});

 test("nine-ball efficiency uses player perspective and excludes zero innings from rates", () => {
  const match: PracticeMatch = { id: 1, played_on: "2026-12-20", game_type: "nine_ball", player_name: "Me", opponent_name: "Example", games: [
    { ...game("player", 2, 0, 0), point_order: "11112211" },
    { ...game("opponent", 0, 0, 0), point_order: "122" },
    { ...game("opponent", 4, 0, 0), player_name: "Example", opponent_name: "Me", point_order: "112222" }
  ] };
  const e = practiceStatistics([match], "Me", "Example").nineBallEfficiency;
  assert.equal(e.differential, 5);
  assert.equal(e.eligibleRacks, 2);
  assert.equal(e.pointsPerInning, 10 / 6);
  assert.equal(e.opponentPointsPerInning, 4 / 6);
  assert.equal(practiceStatistics([]).nineBallEfficiency.pointsPerInning, null);
});

test("rolling match win rate excludes unfinished and rotating sessions and includes ties", () => {
  const matches: PracticeMatch[] = (["player", "tie", "opponent", "player"] as MatchWinner[]).map((winner, i) => ({ id: i+1, played_on: "2026-12-20", game_type: "eight_ball", player_name: "Me", opponent_name: "Example", finished: i !== 3, winner, games: [game("player", 2, 0, 0)] }));
  matches.push({ ...matches[0], id: 5, mixed_players: true });
  const rows = practiceStatistics(matches).rollingMatches[0].rows;
  assert.equal(rows.length, 3);
  assert.equal(rows[1].winRate, 50);
  assert.equal(rows[2].winRate, 100 / 3);
  assert.equal(practiceStatistics(matches, "Me", "Other").rollingMatches[0].rows.length, 0);
});


test("history player filter includes rotating players and excludes unrelated players", async () => {
  const { historyMatchesPlayer } = await import("../../app/javascript/apa/practiceStatistics.ts");
  const match: PracticeMatch = { id: 1, played_on: "2026-12-20", game_type: "eight_ball", player_name: "Alice", opponent_name: "Bob", games: [{ ...game("player", 0, 0, 0), player_name: "Carol", opponent_name: "Bob" }] };
  assert.equal(historyMatchesPlayer(match, "carol"), true);
  assert.equal(historyMatchesPlayer(match, "Alice"), true);
  assert.equal(historyMatchesPlayer(match, "David"), false);
});

 test("consistency measures recent form and recovery within the selected opponent scope", () => {
  const match: PracticeMatch = { id: 1, played_on: "2026-12-20", game_type: "eight_ball", player_name: "Me", opponent_name: "Example", games: (["player", "player", "opponent", "player", "opponent", "opponent"] as const).map(winner => game(winner, 2, 0, 0)) };
  const result = practiceStatistics([match], "Me", "Example").consistency;
  assert.deepEqual(result.transitions, { afterWin: { racks: 3, wins: 1 }, afterLoss: { racks: 2, wins: 1 } });
  assert.deepEqual(result.recentForm[0], { size: 5, racks: 5, wins: 2, winRate: 40 });
  assert.equal(result.recentForm[1].winRate, 50);
  assert.equal(practiceStatistics([match], "Me", "Other").consistency.recentForm[0].winRate, null);
  assert.equal(practiceStatistics([]).consistency.transitions.afterLoss.racks, 0);
});

test("break analysis separates disciplines and excludes unknown breakers", () => {
  const matches: PracticeMatch[] = [
    { id: 1, played_on: "2026-12-20", game_type: "eight_ball", player_name: "Me", opponent_name: "Example", games: [{ ...game("player", 2, 0, 0), breaker: "player" }, { ...game("opponent", 6, 0, 0), breaker: "opponent" }, game("player", 10, 0, 0)] },
    { id: 2, played_on: "2026-12-20", game_type: "nine_ball", player_name: "Me", opponent_name: "Example", games: [{ ...game("opponent", 4, 0, 0), breaker: "player" }] }
  ];
  const stats = practiceStatistics(matches, "Me", "Example");
  assert.equal(stats.breakKnown, 3);
  assert.equal(stats.breakResults[0].averageInnings, 3);
  assert.equal(stats.breakByDiscipline[0].rows[0].winRate, 100);
  assert.equal(stats.breakByDiscipline[1].rows[1].winRate, null);
  assert.equal(practiceStatistics(matches, "Me", "Other").breakKnown, 0);
});

test("dated records use earliest tied achievement and respect opponent filters", () => {
  const matches: PracticeMatch[] = [2, 1].map(id => ({ id, played_on: "2026-12-" + (19 + id), game_type: "eight_ball", player_name: "Me", opponent_name: "Example", games: [{ ...game("player", 0, 0, 0), finish_reason: "eight_on_break" as const }] }));
  const rows = practiceStatistics(matches, "Me", "Example").milestones;
  assert.equal(rows.length, 4);
  assert.equal(rows[0].value, 0);
  assert.equal(rows[0].date, "2026-12-20");
  assert.equal(rows[0].matchId, 1);
  assert.equal(rows[1].date, "2026-12-20");
  assert.deepEqual(practiceStatistics(matches, "Me", "Other").milestones, []);
});

test("individual match trends preserve chronology, filters and missing metrics", () => {
  const rows = individualMatchTrends([
    { id: 2, played_on: "2026-12-21", game_type: "eight_ball", player_name: "Me", opponent_name: "Example", finished: false, games: [game("opponent", 4, 1, 2)] },
    { id: 1, played_on: "2026-12-20", game_type: "eight_ball", player_name: "Me", opponent_name: "Example", finished: true, winner: "player", games: [game("player", 2, 0, 0)] }
  ], "Me", "Example");
  assert.deepEqual(rows.map(row => row.match.id), [1, 2]);
  assert.deepEqual(rows.map(row => row.stats.gameWinRate), [100, 0]);
  assert.deepEqual(rows.map(row => row.stats.matchWinRate), [100, null]);
  assert.equal(rows[0].stats.playerScratchRate, null);
  assert.equal(rows[0].stats.nineBallEfficiency.pointsPerInning, null);
  assert.deepEqual(individualMatchTrends(rows.map(row => row.match), "Me", "Other"), []);
});

test("9-ball outcome efficiency uses player perspective and eligible inning denominators", () => {
  const match: PracticeMatch = { id: 1, played_on: "2026-12-20", game_type: "nine_ball", player_name: "Me", opponent_name: "Example", games: [
    { ...game("player", 2, 0, 0), point_order: "111122" },
    { ...game("opponent", 0, 0, 0), player_name: "Example", opponent_name: "Me", point_order: "1222" },
    { ...game("opponent", 3, 0, 0), point_order: "112222" }
  ] };
  const [wins, losses] = practiceStatistics([match], "Me", "Example").nineBallByOutcome;
  assert.equal(wins.racks, 2);
  assert.equal(wins.pointsPerRack, 3.5);
  assert.equal(wins.differentialPerRack, 2);
  assert.equal(wins.pointShare, 70);
  assert.equal(wins.pointsPerInning, 2);
  assert.equal(wins.eligibleRacks, 1);
  assert.equal(losses.differentialPerRack, -2);
  assert.equal(losses.pointsPerInning, 2 / 3);
  assert.equal(practiceStatistics([]).nineBallByOutcome[0].pointsPerInning, null);
});


test("opponent streaks and point differentials exclude unrelated racks and normalize swapped slots", () => {
  const match: PracticeMatch = { id: 1, played_on: "2026-12-20", game_type: "nine_ball", player_name: "Me", opponent_name: "Example", mixed_players: true, games: [
    { ...game("player", 2, 0, 0), point_order: "1112" },
    { ...game("opponent", 2, 0, 0), opponent_name: "Other", point_order: "12222" },
    { ...game("opponent", 1, 0, 0), player_name: "Example", opponent_name: "Me", point_order: "12222" },
    { ...game("opponent", 3, 0, 0), point_order: "1222" }
  ] };
  const s = practiceStatistics([match], "Me", "Example");
  assert.equal(s.games, 3);
  assert.equal(s.longest, 2);
  assert.equal(s.consistency.currentStreak, -1);
  assert.equal(s.consistency.longestLossStreak, 1);
  assert.equal(s.nineBallEfficiency.differential, 3);
  assert.equal(s.nineBallEfficiency.differentialPerRack, 1);
  assert.equal(practiceStatistics([match], "Me", "Other").nineBallEfficiency.differential, -3);
  assert.equal(practiceStatistics([match], "Me", "Unknown").nineBallEfficiency.differentialPerRack, null);
});


test("dated records identify streak endpoints, daily source and weighted completed-match efficiency", () => {
  const matches: PracticeMatch[] = [
    { id: 1, played_on: "2026-12-20", game_type: "nine_ball", player_name: "Me", opponent_name: "Example", finished: true, winner: "player", games: [
      { ...game("player", 1, 0, 0), point_order: "1111", player_scratches: 0 },
      { ...game("player", 3, 0, 0), point_order: "111111", player_scratches: 0 },
      { ...game("player", 0, 0, 0), point_order: "111111", player_scratches: null }
    ] },
    { id: 2, played_on: "2026-12-21", game_type: "nine_ball", player_name: "Me", opponent_name: "Example", finished: true, winner: "player", games: [
      { ...game("player", 2, 0, 0), point_order: "111", player_scratches: 0 }
    ] },
    { id: 3, played_on: "2026-12-21", game_type: "nine_ball", player_name: "Me", opponent_name: "Example", finished: false, games: [
      { ...game("player", 1, 0, 0), point_order: "111111", player_scratches: 0 }
    ] }
  ];
  const stats = practiceStatistics(matches, "Me", "Example");
  const record = (label: string) => { const row = stats.milestones.find(row => row.label === label); assert.ok(row); return row; };
  assert.equal(stats.records.bestMatchPointsPerInning, 2.5);
  assert.equal(record("Best match 9-ball points per inning").matchId, 1);
  assert.equal(record("Longest rack win streak").matchId, 3);
  assert.equal(record("Longest match win streak").matchId, 2);
  assert.equal(record("Longest scratch-free rack streak").matchId, 1);
  assert.equal(record("Most racks in one day").value, 3);
  assert.equal(record("Most racks in one day").date, "2026-12-20");
  assert.equal(practiceStatistics(matches, "Me", "Other").records.bestMatchPointsPerInning, null);
});
