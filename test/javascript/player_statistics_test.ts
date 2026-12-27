import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { playerMatchMetrics, selectSnapshotTeam } from "../../app/javascript/apa/playerStatistics.ts";

test("calculates match losses and win rate from verified counts", () => {
  assert.deepEqual(playerMatchMetrics({ matches_played: 10, matches_won: 7 }), { played: 10, won: 7, lost: 3, winRate: 70 });
  assert.deepEqual(playerMatchMetrics({ matches_played: 0, matches_won: 0 }), { played: 0, won: 0, lost: 0, winRate: null });
});

test("missing and invalid counts do not produce fabricated statistics", () => {
  const unknown = { played: null, won: null, lost: null, winRate: null };
  for (const player of [{}, { matches_played: null, matches_won: null }, { matches_played: 1, matches_won: 2 }, { matches_played: "8", matches_won: 2 }]) {
    assert.deepEqual(playerMatchMetrics(player as Parameters<typeof playerMatchMetrics>[0]), unknown);
  }
});

test("selects current teams by default and preserves explicitly selected archived teams", () => {
  const teams = [{ external_id: "1", in_latest_sync: false }, { external_id: "2", in_latest_sync: true }];
  assert.equal(selectSnapshotTeam(teams, "")!.external_id, "2");
  assert.equal(selectSnapshotTeam(teams, "1")!.external_id, "1");
  assert.equal(selectSnapshotTeam(teams, "missing")!.external_id, "2");
  assert.equal(selectSnapshotTeam([], ""), undefined);
});

test("team selector is themed and statistics page reads the owner snapshot only", () => {
  const source = (name: string) => readFileSync(new URL("../../app/javascript/apa/" + name, import.meta.url), "utf8");
  assert.match(source("TeamSelect.tsx"), /apa-roster-form apa-team-picker/);
  assert.match(source("TeamSelect.tsx"), /<optgroup/);
  assert.match(source("StatsScreen.tsx"), /fetch\("\/api\/league-snapshot"/);
  assert.doesNotMatch(source("StatsScreen.tsx"), /\/api\/teams\b|temporary_token/);
  assert.match(source("DataManagementScreen.tsx"), /include_player_stats: includeStats/);
});
