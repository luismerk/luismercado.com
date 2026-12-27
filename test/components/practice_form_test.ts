import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";
import react from "@vitejs/plugin-react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

let server: Awaited<ReturnType<typeof createServer>>;
let MatchForm: typeof import("../../app/javascript/apa/PracticeScreen.tsx").MatchForm;
before(async () => {
  server = await createServer({ configFile: false, plugins: [react()], server: { middlewareMode: true, hmr: false, ws: false }, appType: "custom" });
  MatchForm = (await server.ssrLoadModule("/app/javascript/apa/PracticeScreen.tsx")).MatchForm;
});
after(async () => { await server?.close(); });

function render(match: React.ComponentProps<typeof MatchForm>["match"] = undefined, busy = false) {
  return renderToStaticMarkup(createElement(MatchForm, { match, names: ["Alex"], selfName: "Merk", busy, onSave() {} }));
}
const existing: NonNullable<React.ComponentProps<typeof MatchForm>["match"]> = { id: 1, player_name: "Merk", opponent_name: "Alex", game_type: "nine_ball", race_unit: "points", player_race_to: 25, opponent_race_to: 38, played_on: "2026-12-25", games: [], track_scratches: false, classification: "practice", revision: 0, point_order: "", finished: false, mixed_players: false, manually_finished: false, game_started: false, half_inning: false, can_choose_breaker: false, turn_start: null, current_shooter: null, breaker: null, lag_winner_name: null, winner: null, scores: {player: 0, opponent: 0}, points: {player: 0, opponent: 0}, race_scores: {player: 0, opponent: 0}, innings: 0, player_defensive_shots: 0, opponent_defensive_shots: 0, player_scratches: 0, opponent_scratches: 0 };

test("new practice match defaults to self, eight-ball, open-ended and scratch tracking", () => {
  const html = render();
  assert.match(html, /<input[^>]*value="Merk"/);
  assert.match(html, /<option value="eight_ball" selected="">8-ball/);
  assert.match(html, /<option value="open" selected="">Open-ended/);
  assert.match(html, /<option value="yes" selected="">On/);
  assert.match(html, /<button disabled="">Start match<\/button>/);
  assert.doesNotMatch(html, /Score by|APA skill level preset|racks to win/);
});

test("nine-ball handicapped points race restores both targets and APA presets", () => {
  const html = render(existing);
  assert.match(html, /<option value="points" selected="">Points/);
  assert.match(html, /<option value="handicap" selected="">Handicapped race/);
  assert.match(html, /Player 1 points to win/);
  assert.match(html, /Player 2 points to win/);
  assert.match(html, /<option value="3" selected="">SL 3 — 25 points/);
  assert.match(html, /<option value="5" selected="">SL 5 — 38 points/);
  assert.match(html, /<option value="no" selected="">Off/);
  assert.match(html, /<button>Save match<\/button>/);
});

test("fixed race with completed games locks player names and game discipline", () => {
  const html = render({ ...existing, games: [{ id: 1, game_number: 1, winner: "player", innings: 0, player_defensive_shots: 0, opponent_defensive_shots: 0, player_name: "Merk", opponent_name: "Alex", point_order: "", breaker: null, finish_reason: null, player_scratches: null, opponent_scratches: null }] });
  assert.equal((html.match(/<input[^>]*disabled=""[^>]*>/g) || []).length, 2);
  assert.match(html, /Game<select disabled="">/);
});

test("busy form prevents saving and duplicate player names are rejected", () => {
  assert.match(render(existing, true), /<button disabled="">Save match<\/button>/);
  assert.match(render({ ...existing, opponent_name: "Merk" }), /<button disabled="">Save match<\/button>/);
});
