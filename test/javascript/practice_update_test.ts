import test from "node:test";
import assert from "node:assert/strict";
import type { PracticeActionArgs, PracticeMetadata, GameEditPayload } from "../../app/javascript/types/practice.ts";
import { practiceUpdate } from "../../app/javascript/types/practice.ts";

test("each live scoring action retains its exact Rails payload and revision", () => {
  const cases: PracticeActionArgs[] = [
    ["record_lag", {side: null}],
    ["choose_breaker", {breaker: "opponent"}],
    ["end_turn", {side: "player"}],
    ["count", {counter: "player_scratches", delta: 1}],
    ["point", {side: "opponent", delta: -1}],
    ["win", {winner: "player", finish_reason: "eight_scratch"}],
    ["win", {winner: "opponent"}],
    ["change_players", {player_name: "Me", opponent_name: "Alex"}],
  ];
  for (const args of cases) {
    const [action, data] = args;
    assert.deepEqual(practiceUpdate(7, ...args), {action, revision: 7, ...data});
  }
});

test("command-only actions send no scoring or player fields", () => {
  for (const action of ["start_game", "cancel_game", "undo_turn", "finish", "reopen", "undo", "delete"] as const) {
    assert.deepEqual(practiceUpdate(9, action), {action, revision: 9});
    assert.deepEqual(practiceUpdate(9, action, {}), {action, revision: 9});
  }
});

test("match metadata and completed game edits preserve nullable and discipline-specific fields", () => {
  const metadata: PracticeMetadata = {
    player_name: "Me", opponent_name: "Alex", played_on: "2026-12-26",
    game_type: "nine_ball", race_unit: "points", classification: "practice",
    track_scratches: false, player_race_to: null, opponent_race_to: null
  };
  const game = {
    game_id: 2, winner: "player" as const, breaker: null, innings: 3,
    player_defensive_shots: 1, opponent_defensive_shots: 0,
    player_scratches: null, opponent_scratches: null
  };
  assert.deepEqual(practiceUpdate(4, "edit_match", metadata), {action: "edit_match", revision: 4, ...metadata});
  const edits: GameEditPayload[] = [{...game, point_order: "121"}, {...game, finish_reason: null, player_name: "Me", opponent_name: "Alex"}];
  for (const data of edits) {
    assert.deepEqual(practiceUpdate(5, "edit_game", data), {action: "edit_game", revision: 5, ...data});
  }
});
