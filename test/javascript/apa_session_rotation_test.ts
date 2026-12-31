import { test } from "node:test";
import assert from "node:assert/strict";
import {
  actualLineupIds,
  recordAppearances,
  sameRoster,
  selectRotationLineup,
} from "../../app/javascript/apa/sessionRotation.ts";
import type { ScoreObservation, SnapshotTeam } from "../../app/javascript/types/apa.ts";

const first = { player_ids: ["1", "2", "3", "4", "5"] };
const second = { player_ids: ["1", "2", "3", "4", "6"] };
const third = { player_ids: ["2", "3", "4", "5", "6"] };

test("rotation uses the statistical ranking for ties, avoids immediate repeats and balances appearances", () => {
  const appearances = new Map<string, number>();
  assert.equal(selectRotationLineup([first, second, third], { appearances, previousIds: [] }), first);
  recordAppearances(appearances, first.player_ids);
  assert.equal(selectRotationLineup([first, second, third], { appearances, previousIds: first.player_ids }), second);
  recordAppearances(appearances, second.player_ids);
  assert.equal(selectRotationLineup([first, second, third], { appearances, previousIds: second.player_ids }), third);
  assert.equal(selectRotationLineup([first], { appearances, previousIds: first.player_ids }), first);
  assert.equal(selectRotationLineup([], { appearances, previousIds: [] }), undefined);
  assert.ok(sameRoster(first.player_ids, [...first.player_ids].reverse()));
  assert.ok(!sameRoster(first.player_ids, ["1", "1", "2", "3", "4"]));
});

const team: SnapshotTeam = {
  external_id: "team",
  name: "Team",
  players: first.player_ids.map((id) => ({ external_id: id, alias_external_id: "alias-" + id, name: id })),
};
function row(position: number, id: string, extras: Partial<ScoreObservation> = {}): ScoreObservation {
  return {
    external_id: "score-" + position + "-" + id,
    match_external_id: "match",
    team_external_id: "team",
    match_position: position,
    player_external_id: id,
    alias_external_id: "alias-" + id,
    ...extras,
  };
}
test("actual appearances use official positions, team and identity, reject conflicts, and deduplicate", () => {
  const scores = [
    row(1, "1"),
    row(1, "1"),
    row(2, "2"),
    row(2, "3"),
    row(3, "1"),
    row(4, "4", { team_external_id: "opponent" }),
    row(4, "4", { match_external_id: "different" }),
    row(4, "4", { alias_external_id: "unknown" }),
    row(5, "5", { alias_external_id: null }),
    row(6, "4"),
  ];
  const ids = actualLineupIds(team, "match", { match: { scores } });
  assert.deepEqual(ids, ["1", "5"]);
  assert.deepEqual(actualLineupIds(team, "absent", {}), []);
  const counts = new Map<string, number>();
  recordAppearances(counts, [...ids, "1"]);
  assert.deepEqual(
    [...counts],
    [
      ["1", 1],
      ["5", 1],
    ],
  );
});
