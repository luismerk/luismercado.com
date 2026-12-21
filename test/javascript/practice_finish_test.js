import assert from "node:assert/strict";
import test from "node:test";
import { gameFinishMarker } from "../../app/javascript/apa/practiceFinish.js";

test("terminal scratch and eight on the break have distinct accessible winner markers", () => {
  assert.deepEqual(gameFinishMarker("eight_scratch"), { symbol: "*", label: "Opponent scratched on the 8-ball" });
  assert.deepEqual(gameFinishMarker("eight_on_break"), { symbol: "★", label: "8-ball on the break" });
});

test("ordinary, unknown and unrecorded finishes are never marked", () => {
  for (const reason of ["eight_made", "eight_wrong_pocket", "eight_early", null, undefined, "other"]) {
    assert.equal(gameFinishMarker(reason), null);
  }
});
