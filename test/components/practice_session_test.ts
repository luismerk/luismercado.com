import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";
import react from "@vitejs/plugin-react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import type { SavedPracticeMatch } from "../../app/javascript/types/practice.ts";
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

test("selected breaker enables start without enabling scoring", () => {
  const html = render({ breaker: "opponent" });
  assert.match(html, /Alex breaks first/);
  assert.match(html, /<button>Start game<\/button>/);
  assert.match(html, /<button disabled="">Merk won game<\/button>/);
});

test("opponent turn enables only opponent scratch and defense additions", () => {
  const html = render({ game_started: true, current_shooter: "opponent", breaker: "player" });
  for (const label of ["scratches", "defenses"]) {
    assert.match(html, new RegExp('aria-label="Add Merk ' + label + '" disabled=""'));
    assert.match(html, new RegExp('aria-label="Add Alex ' + label + '">'));
  }
});

test("eight regular balls exhaust both nine-ball addition controls", () => {
  const html = render({ game_type: "nine_ball", race_unit: "points", game_started: true, point_order: "11112222" });
  for (const name of ["Merk", "Alex"]) assert.match(html, new RegExp('aria-label="Add ' + name + ' regular balls" disabled=""'));
});

test("active rack blocks player changes and ending the session", () => {
  const html = render({ game_started: true, current_shooter: "player" });
  assert.match(html, /disabled="">Change players<\/button>/);
  assert.match(html, /disabled="">End match<\/button>/);
  assert.match(html, /Finish or cancel the current game/);
});

test("fixed races omit open-ended session controls", () => {
  const html = render({ player_race_to: 3, opponent_race_to: 5 });
  assert.doesNotMatch(html, /Change players|End match/);
  assert.match(html, /Race 3–5/);
});

test("finished sessions omit active scoring and offer reopening when manually ended", () => {
  const html = render({ finished: true, manually_finished: true, mixed_players: true });
  assert.match(html, /Session ended/);
  assert.match(html, /Reopen match/);
  assert.doesNotMatch(html, /Done shooting|Start game|Change players/);
});
