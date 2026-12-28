import type { PracticeMatch } from "../../app/javascript/types/practice.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { practiceStatistics } from "../../app/javascript/apa/practiceStatistics.ts";
test("rolling windows use available racks and exclude missing scratches", () => {
  const match: PracticeMatch = { id: 1, played_on: "2026-12-01", player_name: "Me", opponent_name: "Rival", game_type: "nine_ball", games: Array.from({ length: 12 }, (_, i) => ({ player_name: "Me", opponent_name: "Rival", id: i + 1, game_number: i + 1, winner: i < 2 ? "opponent" : "player", innings: 2, point_order: "1112", player_defensive_shots: 0, opponent_defensive_shots: 0, player_scratches: i === 11 ? 0 : null })) };
  const [ten, twentyFive] = practiceStatistics([match]).rolling;
  assert.equal(ten.rows.at(-1)!.racks, 10);
  assert.equal(ten.rows.at(-1)!.winRate, 100);
  assert.equal(ten.rows.at(-1)!.scratchRacks, 1);
  assert.equal(ten.rows.at(-1)!.scratches, 0);
  assert.equal(ten.rows[0].scratches, null);
  assert.equal(ten.rows.at(-1)!.pointsPerInning, 1.5);
  assert.equal(twentyFive.rows.at(-1)!.racks, 12);
  assert.equal(practiceStatistics([match], "Rival").rolling[0].rows.at(-1)!.winRate, 0);
});
