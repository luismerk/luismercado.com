import { test } from "node:test";
import assert from "node:assert/strict";
import { lineupCombinations } from "../../app/javascript/apa/lineupCombinations.js";

const roster = levels => levels.map((skill_level, id) => ({ id, skill_level }));
test("accepts exactly 23 and rejects over-limit and three seniors", () => {
  assert.equal(lineupCombinations(roster([7,6,4,3,3])).length, 1);
  assert.equal(lineupCombinations(roster([7,6,4,4,3])).length, 0);
  assert.equal(lineupCombinations(roster([6,6,6,2,2])).length, 0);
});
test("excludes unknown skills and returns unique five-player combinations", () => {
  const results = lineupCombinations(roster([2,3,4,4,5,5,null]));
  assert.equal(results.length, 6);
  assert.ok(results.every(row => new Set(row.player_ids).size === 5 && !row.player_ids.includes(6)));
  assert.equal(lineupCombinations(roster([2,3,4,5,null])).length, 0);
});
