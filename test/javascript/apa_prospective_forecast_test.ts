import assert from "node:assert/strict";
import { test } from "node:test";
import { spawnSync } from "node:child_process";
import { prospectiveForecast } from "../../app/javascript/apa/prospectiveForecast.ts";
import type { ForecastInput } from "../../app/javascript/apa/prospectiveForecast.ts";
import { lineupPlanningModel } from "../../app/javascript/apa/lineupPlanningModel.ts";

function fixture(): ForecastInput {
  const players = Array.from({ length: 5 }, (_, i) => ({
    name: "Own", external_id: String(100 + i), alias_external_id: String(200 + i), skill_level: 3,
  }));
  const opponents = Array.from({ length: 5 }, (_, i) => ({
    name: "Opponent", external_id: String(300 + i), alias_external_id: String(400 + i), skill_level: 3,
  }));
  const home = { external_id: "1", name: "Home" };
  const away = { external_id: "2", name: "Away" };
  const match = { external_id: "91", starts_at: "2027-01-03T00:00:00Z", home, away };
  const team = { ...home, players, opponent_rosters: { "2": { players: opponents } }, schedule: { matches: [match] } };
  const normalizedHistory = Object.fromEntries(players.map((player, i) => {
    const id = String(600 + i);
    return [id, { scores: [{
      external_id: id, match_external_id: id, match_position: 1,
      player_external_id: player.external_id, alias_external_id: player.alias_external_id,
      opponent_alias_external_id: String(700 + i), skill_level: 3, opponent_skill_level: 3,
      starts_at: "2026-12-01T00:00:00Z", points: 3, opponent_points: 0, won: true,
    }] }];
  }));
  return { team, teams: [team], match, normalizedHistory, asOf: Date.parse("2026-12-31T00:00:00Z"),
    strategy: "win", allowConditional: false, unavailable: [], required: [] };
}

test("capture matches the shared planner conditional pairing, not an all-lineup average", () => {
  const input = fixture();
  const result = prospectiveForecast(input);
  assert.ok(result);
  const model = lineupPlanningModel({ ...input, players: input.team.players.map(p => ({ ...p, id: p.external_id! })), preferred: [] });
  const pairing = model.recommended!.projection.optimalPairing!;
  assert.equal(result.win_probability, pairing.winProbability);
  assert.equal(result.tie_probability, pairing.tieProbability);
  assert.equal(result.loss_probability, pairing.lossProbability);
  assert.equal(result.matchups.length, 5);
  assert.ok(result.score_distribution.every(row => Number.isInteger(row.points) && Number.isInteger(row.opponent_points)));
  assert.ok(Math.abs(result.score_distribution.reduce((sum, row) => sum + row.probability, 0) - 1) < 1e-9);
});

test("no evidence, future evidence, or unavailable player cannot produce a forecast", () => {
  const input = fixture();
  assert.equal(prospectiveForecast({ ...input, normalizedHistory: {} }), null);
  assert.equal(prospectiveForecast({ ...input, asOf: Date.parse("2026-11-01T00:00:00Z") }), null);
  assert.equal(prospectiveForecast({ ...input, unavailable: ["100"] }), null);
});

test("stdin runner shares the exact forecast calculation", () => {
  const input = fixture();
  const run = spawnSync(process.execPath, ["script/apa_prospective_forecast.ts"], {
    input: JSON.stringify(input), encoding: "utf8",
  });
  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual(JSON.parse(run.stdout), prospectiveForecast(input));
});
