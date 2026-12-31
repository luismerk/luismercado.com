import assert from "node:assert/strict";
import { test } from "node:test";
import type { EvidenceMap, ScoreObservation } from "../../app/javascript/types/apa.ts";
import { replayTeamPredictions } from "../../app/javascript/apa/teamPredictionReplay.ts";
import { teamReplayEvidence } from "../../app/javascript/apa/teamReplayEvidence.ts";

const cutoff = Date.parse("2026-12-31T12:00:00Z");
function rows(id: string, date: string, points = 2, opponentPoints = 1): ScoreObservation[] {
  return Array.from({ length: 5 }, (_, i) => ({
    external_id: id + ":" + i,
    match_external_id: id,
    match_position: i + 1,
    starts_at: date,
    team_external_id: "A",
    opponent_team_external_id: "B",
    alias_external_id: "a" + i,
    opponent_alias_external_id: "b" + i,
    player_external_id: "a" + i,
    opponent_external_id: "b" + i,
    skill_level: 3,
    opponent_skill_level: 3,
    points,
    opponent_points: opponentPoints,
    won: points > opponentPoints,
  }));
}
const earlier = rows("early", "2026-11-01T00:00:00Z");
const target = rows("target", "2026-12-01T00:00:00Z");
const later = rows("future", "2027-01-01T00:00:00Z");
function mirror(row: ScoreObservation): ScoreObservation {
  return {
    ...row,
    external_id: row.external_id + ":mirror",
    team_external_id: row.opponent_team_external_id,
    opponent_team_external_id: row.team_external_id,
    alias_external_id: row.opponent_alias_external_id,
    opponent_alias_external_id: row.alias_external_id,
    player_external_id: row.opponent_external_id,
    opponent_external_id: row.player_external_id,
    skill_level: row.opponent_skill_level,
    opponent_skill_level: row.skill_level,
    points: row.opponent_points,
    opponent_points: row.points,
    won: !row.won,
  };
}
const history: EvidenceMap = { early: { scores: earlier }, target: { scores: target } };

test("team replay excludes future results, deduplicates mirrored positions, and uses earlier observations only", () => {
  const result = replayTeamPredictions(history, { now: cutoff, after: Date.parse("2026-11-15") });
  const sameTime = rows("same", "2026-12-01T00:00:00Z", 0, 3).slice(0, 4);
  const appended = replayTeamPredictions(
    {
      ...history,
      target: { scores: [...target, ...target.map(mirror)] },
      same: { scores: sameTime },
      future: { scores: later },
    },
    { now: cutoff, after: Date.parse("2026-11-15") },
  );
  assert.equal(result.count, 1);
  assert.equal(result.positions, 5);
  assert.equal(result.ownCovered, 5);
  assert.equal(appended.count, 1);
  assert.deepEqual(appended.models, result.models);
  assert.equal(appended.excluded, 1);
  assert.equal(
    result.models[2].bins.reduce((sum, bin) => sum + bin.count, 0),
    2,
  );
});
test("incomplete, contradictory, duplicate-player, and incoherent team matches never become evaluated totals", () => {
  const conflict = rows("conflict", "2026-12-02T00:00:00Z");
  const repeated = rows("repeated", "2026-12-03T00:00:00Z");
  repeated[4].alias_external_id = repeated[0].alias_external_id;
  const incoherent = rows("incoherent", "2026-12-04T00:00:00Z");
  incoherent[4].opponent_team_external_id = "C";
  const evidence = teamReplayEvidence(
    {
      ...history,
      conflict: { scores: [...conflict, { ...conflict[0], points: 3, opponent_points: 0 }] },
      repeated: { scores: repeated },
      incoherent: { scores: incoherent },
      partial: { scores: rows("partial", "2026-12-05T00:00:00Z").slice(0, 4) },
    },
    cutoff,
  );
  assert.equal(evidence.complete.length, 2);
  assert.equal(evidence.excluded, 4);
});
test("no eligible samples produce null metrics rather than zero errors or fabricated probabilities", () => {
  const result = replayTeamPredictions(history, { now: cutoff, after: cutoff });
  assert.equal(result.count, 0);
  assert.equal(result.models[2].scoreLoss, null);
  assert.equal(result.models[2].exactScore, null);
  assert.equal(result.interval, null);
});
