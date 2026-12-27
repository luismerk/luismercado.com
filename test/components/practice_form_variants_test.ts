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

test("even eight-ball race renders a single rack target", () => {
  const html = render({...existing, game_type: "eight_ball", race_unit: "racks", player_race_to: 5, opponent_race_to: 5});
  assert.match(html, /<option value="even" selected="">Even race/);
  assert.match(html, /racks to win \(both\)/);
  assert.doesNotMatch(html, /Player 2 racks to win|APA skill level preset|Score by/);
});

test("nine-ball rack race does not show points presets", () => {
  const html = render({...existing, race_unit: "racks", player_race_to: 3, opponent_race_to: 5});
  assert.match(html, /Player 1 racks to win/);
  assert.match(html, /Player 2 racks to win/);
  assert.doesNotMatch(html, /APA skill level preset/);
});

test("custom points targets select custom presets", () => {
  const html = render({...existing, player_race_to: 26, opponent_race_to: 39});
  assert.equal((html.match(/<option value="" selected="">Custom target/g) || []).length, 2);
});

test("open-ended match with completed games keeps names editable but locks discipline", () => {
  const html = render({...existing, player_race_to: null, opponent_race_to: null, games: [{ id: 1, game_number: 1, winner: "player", innings: 0, player_defensive_shots: 0, opponent_defensive_shots: 0, player_name: "Merk", opponent_name: "Alex", point_order: "", breaker: null, finish_reason: null, player_scratches: null, opponent_scratches: null }]});
  assert.match(html, /Game<select disabled="">/);
  assert.doesNotMatch(html, /<input[^>]*disabled=""/);
});

test("active rack locks player names and scratch settings", () => {
  const html = render({...existing, game_started: true});
  assert.equal((html.match(/<input[^>]*disabled=""[^>]*>/g) || []).length, 2);
  assert.match(html, /Track scratches<select disabled="">/);
});

test("classification is restored and busy state locks classification", () => {
  const html = render({...existing, classification: "competitive"}, true);
  assert.match(html, /Classification<select disabled="">/);
  assert.match(html, /<option value="competitive" selected="">Competitive/);
});

test("blank and case-insensitive duplicate names cannot be saved", () => {
  for (const opponent_name of [" ", "merk", " MERK "]) {
    assert.match(render({...existing, opponent_name}), /<button disabled="">Save match<\/button>/);
  }
});
