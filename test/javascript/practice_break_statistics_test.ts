import type { PracticeMatch, PracticeGame, PlayerSide } from "../../app/javascript/types/practice.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { practiceStatistics } from "../../app/javascript/apa/practiceStatistics.ts";

test("break statistics normalize player perspective and exclude unknown breakers", () => {
  const match: PracticeMatch = { id: 1, played_on: "2026-12-01", game_type: "nine_ball", player_name: "Me", opponent_name: "Rival", games: [
    { game_number: 1, breaker: "player", winner: "player", point_order: "11122" },
    { game_number: 2, breaker: "opponent", winner: "opponent", point_order: "1222" },
    { game_number: 3, breaker: null, winner: "player", point_order: "11" }
  ] .map((game, i): PracticeGame => ({ player_name: "Me", opponent_name: "Rival", id: i + 1, innings: 2, player_defensive_shots: 0, opponent_defensive_shots: 0, ...game, winner: game.winner as PlayerSide, breaker: game.breaker as PlayerSide | null })) };
  const stats = practiceStatistics([match]);
  assert.equal(stats.breakKnown, 2);
  assert.equal(stats.breakAdvantage, 100);
  assert.equal(stats.firstBreakRate, 100);
  assert.equal(stats.breakResults[0].pointsPerRack, 3);
  const rival = practiceStatistics([match], "Rival");
  assert.equal(rival.breakResults[0].wins, 1);
  assert.equal(rival.firstBreakRate, 0);
  assert.equal(rival.breakResults[0].pointsPerRack, 3);
  assert.equal(practiceStatistics([match], "Me", "Other").breakAdvantage, null);
});

test("actual lag is independent of first break and excludes unknown outcomes", () => {
  const match: PracticeMatch = { id: 1, played_on: "2026-12-01", game_type: "eight_ball", player_name: "Other", opponent_name: "Rival", lag_winner_name: "Rival", games: [
    { game_number: 1, player_name: "Me", opponent_name: "Rival", breaker: "player", winner: "player" },
    { game_number: 2, player_name: "Other", opponent_name: "Rival", breaker: "opponent", winner: "opponent" }
  ] .map((game, i): PracticeGame => ({ id: i + 1, innings: 2, player_defensive_shots: 0, opponent_defensive_shots: 0, ...game, winner: game.winner as PlayerSide, breaker: game.breaker as PlayerSide | null })) };
  assert.equal(practiceStatistics([match]).lagRate, 0);
  assert.equal(practiceStatistics([match]).firstBreakRate, 100);
  assert.equal(practiceStatistics([match], "Rival", "Me").lagRate, 100);
  assert.equal(practiceStatistics([match], "Rival", "Other").lagKnown, 0);
  assert.equal(practiceStatistics([{ ...match, lag_winner_name: null }]).lagRate, null);
});
