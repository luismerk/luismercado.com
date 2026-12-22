import test from "node:test";
import assert from "node:assert/strict";
import { sortPlayers } from "../../app/javascript/apa/playerStatistics.js";
test("sorts known statistics descending, keeps zero and puts unknown last", () => {
  const players = [{name:"A"}, {name:"B", matches_played:0, matches_won:0}, {name:"C", matches_played:4, matches_won:3}];
  assert.deepEqual(sortPlayers(players,"played").map(p=>p.name), ["C","B","A"]);
  assert.deepEqual(sortPlayers(players,"name").map(p=>p.name), ["A","B","C"]);
  assert.deepEqual(players.map(p=>p.name), ["A","B","C"]);
});
