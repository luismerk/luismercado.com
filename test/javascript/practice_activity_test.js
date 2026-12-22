import { test } from "node:test";
import assert from "node:assert/strict";
import { activityDays } from "../../app/javascript/apa/practiceActivity.js";
test("calendar includes empty dates and filters opponents", () => {
  const match = { played_on: "2026-03-08", player_name: "Me", opponent_name: "Rival", games: [{ winner: "player" }, { winner: "opponent" }] };
  const days = activityDays([match], "Me", "Rival", "2026-03-07", "2026-03-09");
  assert.deepEqual(days.map(day => day.racks), [0, 2, 0]);
  assert.deepEqual(days.map(day => day.matches), [0, 1, 0]);
  assert.equal(days[1].weekday, 0);
  assert.equal(activityDays([match], "Me", "Other", "2026-03-08", "2026-03-08")[0].racks, 0);
});
