import type { PracticeMatch, PracticeGame, PlayerSide } from "../../app/javascript/types/practice.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { practiceStatistics } from "../../app/javascript/apa/practiceStatistics.ts";
test("consistency compares equal halves and normalizes perspective", () => {
  const match: PracticeMatch = { id: 1, played_on: "2026-12-01", finished: true, winner: "player", player_name: "Me", opponent_name: "Rival", game_type: "eight_ball", games: ["player", "player", "player", "opponent", "opponent"].map((winner, i): PracticeGame => ({ player_name: "Me", opponent_name: "Rival", id: i + 1, game_number: i + 1, winner: winner as PlayerSide, innings: 2, player_defensive_shots: 0, opponent_defensive_shots: 0 })) };
  const result = practiceStatistics([match]).consistency;
  assert.deepEqual(result.recentResults, ["W", "W", "W", "L", "L"]);
  assert.equal(result.currentStreak, -2);
  assert.equal(result.longestLossStreak, 2);
  assert.deepEqual(result.progression, { early: { racks: 2, wins: 2 }, late: { racks: 2, wins: 0 }, sessions: 1 });
  assert.equal(practiceStatistics([match], "Rival").consistency.currentStreak, 2);
  assert.equal(practiceStatistics([match], "Me", "Other").consistency.progression.sessions, 0);
});
