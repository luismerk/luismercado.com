import assert from "node:assert/strict";
import test from "node:test";
import { practiceStatistics, opponentKey } from "../../app/javascript/apa/practiceStatistics.js";

const game = (winner, innings, player_defensive_shots, opponent_defensive_shots) =>
  ({ winner, innings, player_defensive_shots, opponent_defensive_shots });

test("computes completed game and match statistics, including ties and unfinished matches", () => {
  const stats = practiceStatistics([
    { id: 2, played_on: "2026-12-20", finished: false, games: [game("player", 2, 4, 0)] },
    { id: 1, played_on: "2026-12-19", finished: true, winner: "tie", games: [
      game("opponent", 6, 2, 1), game("player", 4, 1, 2)
    ] },
    { id: 3, played_on: "2026-12-21", finished: true, winner: "player", games: [game("player", 0, 0, 0)] }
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
