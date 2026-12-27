import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";
import react from "@vitejs/plugin-react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import type { SavedPracticeMatch, SavedPracticeGame } from "../../app/javascript/types/practice.ts";
let server: Awaited<ReturnType<typeof createServer>>;
let MatchDetail: typeof import("../../app/javascript/apa/PracticeScreen.tsx").MatchDetail;
before(async () => {
  server = await createServer({ configFile: false, plugins: [react()], server: { middlewareMode: true, hmr: false, ws: false }, appType: "custom" });
  MatchDetail = (await server.ssrLoadModule("/app/javascript/apa/PracticeScreen.tsx")).MatchDetail;
});
after(async () => { await server?.close(); });

const base: SavedPracticeMatch = { id: 1, classification: "practice", revision: 0, finished: false, mixed_players: false, manually_finished: false, half_inning: false, turn_start: null, current_shooter: null, breaker: null, lag_winner_name: null, winner: null, race_scores: {player: 0, opponent: 0}, player_name: "Me", opponent_name: "Alex", played_on: "2026-12-25", game_type: "eight_ball", race_unit: "racks", player_race_to: null, opponent_race_to: null, games: [], scores: {player: 0, opponent: 0}, points: {player: 0, opponent: 0}, track_scratches: true, innings: 0, player_defensive_shots: 0, opponent_defensive_shots: 0, player_scratches: 0, opponent_scratches: 0, point_order: "", can_choose_breaker: true, game_started: false };
function render(overrides: Partial<SavedPracticeMatch> = {}) {
  return renderToStaticMarkup(createElement(MatchDetail, { match: {...base, ...overrides}, names: ["Me", "Alex"], selfName: "Merk", busy: false, async mutate() { return true; }, onBack() {} }));
}

test("unstarted rack requires breaker selection and disables scoring", () => {
  const html = render();
  assert.match(html, /Merk vs Alex/);
  assert.match(html, /Actual lag winner/);
  assert.match(html, /<button disabled="">Start game<\/button>/);
  assert.match(html, /<button disabled="">Merk won game<\/button>/);
  assert.equal((html.match(/<button disabled="">Done shooting<\/button>/g) || []).length, 2);
  assert.match(html, /No completed games/);
});

test("active shooter alone can end turn and add defensive shots", () => {
  const html = render({ game_started: true, breaker: "player", current_shooter: "player", can_choose_breaker: false });
  assert.match(html, /Game in progress/);
  assert.match(html, /At the table/);
  assert.match(html, /Waiting/);
  assert.equal((html.match(/<button>Done shooting<\/button>/g) || []).length, 1);
  assert.equal((html.match(/<button disabled="">Done shooting<\/button>/g) || []).length, 1);
  assert.match(html, /aria-label="Add Alex defenses" disabled=""/);
  assert.match(html, /aria-label="Add Merk defenses">/);
  assert.match(html, /Innings increase automatically/);
});

test("nine-ball exposes point controls and respects disabled scratch tracking", () => {
  const html = render({ game_type: "nine_ball", race_unit: "points", track_scratches: false, game_started: true, breaker: "player", current_shooter: "player", point_order: "112" });
  assert.match(html, /Merk 9-ball \+2/);
  assert.match(html, /Merk regular balls/);
  assert.match(html, /Alex regular balls/);
  assert.match(html, /Points races finish after the rack/);
  assert.doesNotMatch(html, /Merk scratches|Alex scratches|Merk won game/);
});

test("historical scratch data remains visible even when current tracking is off", () => {
  const game: SavedPracticeGame = { point_order: "", id: 1, game_number: 1, player_name: "Me", opponent_name: "Alex", winner: "player", breaker: "opponent", finish_reason: "eight_scratch", innings: 4, player_defensive_shots: 1, opponent_defensive_shots: 0, player_scratches: null, opponent_scratches: 1 };
  const html = render({ games: [game], track_scratches: false });
  assert.match(html, /Scratch on the 8-ball/);
  assert.match(html, /P1 scr\./);
  assert.match(html, /P2 scr\./);
  assert.match(html, /scratch totals were not recorded for that game/);
  assert.match(html, /aria-label="Edit game 1"/);
});
