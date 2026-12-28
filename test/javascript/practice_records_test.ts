import type { PracticeMatch } from "../../app/javascript/types/practice.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { practiceStatistics } from "../../app/javascript/apa/practiceStatistics.ts";

test("personal records respect perspective and missing scratch data", () => {
  const match: PracticeMatch = { id: 1, played_on: "2026-12-01", game_type: "eight_ball", player_name: "Me", opponent_name: "Rival", games: [0, null, 0].map((scratch, i) => ({ player_name: "Me", opponent_name: "Rival",
    id: i + 1, game_number: i + 1, winner: "player", innings: i + 1, player_scratches: scratch, opponent_scratches: 0,
    player_defensive_shots: 0, opponent_defensive_shots: 0, finish_reason: i === 0 ? "eight_on_break" : "eight_made"
  })) };
  const result = practiceStatistics([match]);
  assert.equal(result.longest, 3);
  assert.equal(result.records.longestScratchFree, 1);
  assert.equal(result.records.fewestWinningInnings, 1);
  assert.equal(result.records.mostRacksPerDay, 3);
  assert.equal(result.records.eightOnBreak, 1);
  assert.equal(practiceStatistics([match], "Rival").records.fewestWinningInnings, null);
  assert.equal(practiceStatistics([match], "Me", "Other").records.mostRacksPerDay, null);
});
