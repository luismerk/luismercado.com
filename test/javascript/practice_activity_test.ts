import type { PracticeMatch } from "../../app/javascript/types/practice.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { activityDays, activityMonths } from "../../app/javascript/apa/practiceActivity.ts";
test("calendar includes empty dates and filters opponents", () => {
  const match: PracticeMatch = { id: 1, game_type: "eight_ball", played_on: "2026-03-08", player_name: "Me", opponent_name: "Rival", games: [{ player_name: "Me", opponent_name: "Rival", id: 1, game_number: 1, innings: 0, player_defensive_shots: 0, opponent_defensive_shots: 0, winner: "player" }, { player_name: "Me", opponent_name: "Rival", id: 2, game_number: 2, innings: 0, player_defensive_shots: 0, opponent_defensive_shots: 0, winner: "opponent" }] };
  const days = activityDays([match], "Me", "Rival", { start: "2026-03-07", end: "2026-03-09" });
  assert.deepEqual(days.map(day => day.racks), [0, 2, 0]);
  assert.deepEqual(days.map(day => day.matches), [0, 1, 0]);
  assert.equal(days[1].weekday, 0);
  assert.equal(activityDays([match], "Me", "Other", { start: "2026-03-08", end: "2026-03-08" })[0].racks, 0);
});

test("monthly summaries include partial months and player perspective", () => {
  const match: PracticeMatch = { id: 1, game_type: "eight_ball", played_on: "2026-03-01", player_name: "Rival", opponent_name: "Me", games: [{ player_name: "Rival", opponent_name: "Me", id: 2, game_number: 2, innings: 0, player_defensive_shots: 0, opponent_defensive_shots: 0, winner: "opponent" }, { player_name: "Rival", opponent_name: "Me", id: 1, game_number: 1, innings: 0, player_defensive_shots: 0, opponent_defensive_shots: 0, winner: "player" }] };
  const rows = activityMonths(activityDays([match], "Me", "Rival", { start: "2026-02-28", end: "2026-03-02" }));
  assert.deepEqual(rows[0], { month: "2026-02", from: "2026-02-28", to: "2026-02-28", days: 1, activeDays: 0, racks: 0, wins: 0, matches: 0, winRate: null, racksPerActiveDay: null });
  assert.equal(rows[1].activeDays, 1);
  assert.equal(rows[1].days, 2);
  assert.equal(rows[1].winRate, 50);
  assert.equal(rows[1].racksPerActiveDay, 2);
});
