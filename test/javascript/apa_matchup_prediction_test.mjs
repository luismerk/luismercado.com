import { test } from "node:test";
import assert from "node:assert/strict";
import { predictMatchup } from "../../app/javascript/apa/matchupPrediction.js";

const player = {skill_level:3};
const opponent = {skill_level:4,alias_external_id:"opponent"};
const row = (id,extra={}) => ({external_id:id,skill_level:3,opponent_skill_level:4,won:true,points:2,opponent_points:1,...extra});
test("unknown skills are excluded and missing evidence is neutral", () => {
  assert.equal(predictMatchup({skill_level:null},opponent),null);
  const result = predictMatchup(player,opponent);
  assert.equal(result.winProbability,0.5);
  assert.equal(result.expectedPoints,1.5);
  assert.equal(result.coverage,"none");
});
test("small samples shrink toward neutral and points are separate from wins", () => {
  const result = predictMatchup(player,opponent,[row("a")]);
  assert.equal(result.winProbability,5/9);
  assert.equal(result.expectedPoints,14/9);
  assert.equal(result.expectedOpponentPoints,13/9);
  assert.equal(result.coverage,"limited");
});
test("current own skill is required and direct evidence has exclusive weight", () => {
  const result = predictMatchup(player,opponent,[row("a",{opponent_alias_external_id:"opponent"}),row("b",{opponent_skill_level:5}),row("c",{skill_level:2})]);
  assert.equal(result.sampleSize,2);
  assert.equal(result.headToHeadMatches,1);
  assert.equal(result.sameLevelMatches,1);
  assert.equal(result.evidenceWeight,2.25);
});
test("duplicate positions and future or undated observations are excluded in backtests", () => {
  const common = {match_external_id:"m",match_position:1,starts_at:"2026-01-01"};
  const result = predictMatchup(player,opponent,[row("a",common),row("b",common),row("c",{starts_at:"2026-02-01"}),row("d")],{asOf:Date.parse("2026-02-01")});
  assert.equal(result.sampleSize,1);
});
test("zero points count while unknown points do not", () => {
  const result = predictMatchup(player,opponent,[row("a",{won:false,points:0,opponent_points:3}),row("b",{points:null,opponent_points:null})]);
  assert.equal(result.pointsSampleSize,1);
  assert.equal(result.expectedPoints,12/9);
  assert.equal(result.expectedOpponentPoints,15/9);
});
