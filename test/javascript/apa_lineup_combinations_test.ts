import { test } from "node:test";
import assert from "node:assert/strict";
import { lineupCombinations, filterLineups } from "../../app/javascript/apa/lineupCombinations.ts";

const roster = (levels: (number | null)[]) => levels.map((skill_level, id) => ({ id, skill_level }));
test("accepts exactly 23 and rejects over-limit and three seniors", () => {
  assert.equal(lineupCombinations(roster([7,6,4,3,3])).length, 1);
  assert.equal(lineupCombinations(roster([7,6,4,4,3])).length, 0);
  assert.equal(lineupCombinations(roster([6,6,6,2,2])).length, 0);
});
test("includes provisional skills and returns unique five-player combinations", () => {
  const results = lineupCombinations(roster([2,3,4,4,5,5,null]));
  assert.equal(results.length, 21);
  assert.ok(results.every(row => new Set(row.player_ids).size === 5));
  assert.equal(lineupCombinations(roster([2,3,4,5,null])).length, 1);
});

test("availability and required players constrain synchronized roster combinations", () => {
  const players = roster([2,3,4,4,5,5,null]);
  const results = filterLineups(players, [0], [1]);
  assert.equal(results.length, 5);
  assert.deepEqual(results[0].player_ids, [1,2,3,4,5]);
  assert.equal(filterLineups(players, [0], [0]).length, 0);
  assert.equal(filterLineups(players, [], [6]).length, 15);
  assert.equal(filterLineups(roster([2,2,2,2,2,2,2,2,2])).length, 0);
});

import { selectSnapshotTeam } from "../../app/javascript/apa/playerStatistics.ts";

test("lineups use the selected snapshot roster and fall back to the current team", () => {
  const teams = [
    { external_id: "12", in_latest_sync: false, players: roster([7,6,4,4,3]) },
    { external_id: "13", in_latest_sync: true, players: roster([7,6,4,3,3]) }
  ];
  assert.equal(filterLineups(selectSnapshotTeam(teams, "12")!.players).length, 0);
  assert.equal(filterLineups(selectSnapshotTeam(teams, "13")!.players).length, 1);
  assert.equal(selectSnapshotTeam(teams, "other-owner")!.external_id, "13");
  assert.equal(selectSnapshotTeam([], "12"), undefined);
});

test("provisional skill counts toward cap and invalid numeric levels remain excluded", () => {
  assert.equal(lineupCombinations(roster([7,6,4,3,null]))[0].total_skill,23);
  assert.equal(lineupCombinations(roster([7,6,5,3,null])).length,0);
  assert.equal(lineupCombinations(roster([3,3,3,3,1])).length,0);
});
