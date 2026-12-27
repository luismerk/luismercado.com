import { test } from "node:test";
import assert from "node:assert/strict";
import { rosterSummary } from "../../app/javascript/apa/rosterSummary.ts";

test("uses weighted player win rate and separate roster observation", () => {
  const result = rosterSummary({ players: [2,3,4,6,7].map(skill_level => ({name: `Player ${skill_level}`, skill_level})), player_statistics: { players: [{name: "A", matches_played: 10, matches_won: 2}, {name: "B", matches_played: 2, matches_won: 2}, {name: "Unknown"}] } });
  assert.equal(result.averageSkill, 4.4);
  assert.equal(result.lineups, 1);
  assert.equal(result.played, 12);
  assert.equal(result.won, 4);
  assert.equal(result.winRate, 100 * 4 / 12);
  assert.equal(result.knownStats, 2);
});
test("unknown values remain unknown; observed zero is distinct", () => {
  const result = rosterSummary({players: [{name: "Unknown", skill_level: null}]});
  assert.equal(result.averageSkill, null);
  assert.equal(result.lineups, null);
  assert.equal(result.played, null);
  const zero = rosterSummary({players: [], player_statistics: {players: [{name: "Zero", matches_played: 0, matches_won: 0}]}});
  assert.equal(zero.played, 0);
  assert.equal(zero.winRate, null);
});
