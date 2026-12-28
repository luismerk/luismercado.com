import type { PracticeMatch } from "../../app/javascript/types/practice.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { comparisonMatches, comparisonStats, comparisonPercent } from "../../app/javascript/pool/officialComparison.ts";

test("comparison uses completed fixed eight ball practice races for selected player", () => {
  const match: PracticeMatch = { id: 1, played_on: "2026-12-01", game_type: "eight_ball", player_name: "Me", opponent_name: "Rival", player_race_to: 1, opponent_race_to: 1, finished: true, winner: "player", games: [{ player_name: "Me", opponent_name: "Rival", id: 1, game_number: 1, winner: "player", innings: 2, player_defensive_shots: 0, opponent_defensive_shots: 0 }] };
  const matches: PracticeMatch[] = [match, { ...match, id: 2, game_type: "nine_ball" }, { ...match, id: 3, player_race_to: null, opponent_race_to: null }, { ...match, id: 4, classification: "competitive" }, { ...match, id: 5, finished: false }, { ...match, id: 6, mixed_players: true }];
  assert.deepEqual(comparisonMatches(matches), [match]);
  assert.equal(comparisonStats(matches, "Me").matchWins, 1);
  assert.equal(comparisonStats(matches, "Rival").matchWins, 0);
  assert.equal(comparisonStats(matches, "Other").matches, 0);
});

test("unknown and empty official samples have no win percentage", () => {
  assert.equal(comparisonPercent(null, null), "—");
  assert.equal(comparisonPercent(0, 0), "—");
  assert.equal(comparisonPercent(0, 4), "0.0%");
  assert.equal(comparisonPercent(3, 4), "75.0%");
});
