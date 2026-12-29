import type { ScoreObservation } from "../../app/javascript/types/apa.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { predictMatchup } from "../../app/javascript/apa/matchupPrediction.ts";

const player = {skill_level:3};
const opponent = {skill_level:4,alias_external_id:"opponent"};
const row = (id: string,extra: Partial<ScoreObservation>={}) => ({external_id:id,skill_level:3,opponent_skill_level:4,won:true,points:2,opponent_points:1,...extra});
test("unknown skills are excluded and missing evidence is neutral", () => {
  assert.equal(predictMatchup({skill_level:null},opponent),null);
  assert.equal(predictMatchup({skill_level:0},opponent),null);
  assert.equal(predictMatchup(player,opponent,[row("unrated-own",{skill_level:0}),row("unrated-opponent",{opponent_skill_level:0})])!.sampleSize,0);
  const result = predictMatchup(player,opponent);
  assert.ok(result);
  assert.equal(result.winProbability,0.5);
  assert.equal(result.expectedPoints,1.5);
  assert.equal(result.coverage,"none");
});
test("small samples shrink toward neutral and points are separate from wins", () => {
  const result = predictMatchup(player,opponent,[row("a")]);
  assert.ok(result);
  assert.equal(result.winProbability,5/9);
  assert.equal(result.expectedPoints,14/9);
  assert.equal(result.expectedOpponentPoints,13/9);
  assert.equal(result.coverage,"limited");
});
test("current own skill is required and direct evidence has exclusive weight", () => {
  const result = predictMatchup(player,opponent,[row("a",{opponent_alias_external_id:"opponent"}),row("b",{opponent_skill_level:5}),row("c",{skill_level:2})]);
  assert.ok(result);
  assert.equal(result.sampleSize,2);
  assert.equal(result.headToHeadMatches,1);
  assert.equal(result.sameLevelMatches,1);
  assert.equal(result.evidenceWeight,2.25);
});
test("duplicate positions and future or undated observations are excluded in backtests", () => {
  const common = {match_external_id:"m",match_position:1,starts_at:"2026-01-01"};
  const result = predictMatchup(player,opponent,[row("a",common),row("b",common),row("c",{starts_at:"2026-02-01"}),row("d")],{asOf:Date.parse("2026-02-01")});
  assert.ok(result);
  assert.equal(result.sampleSize,1);
});
test("zero points count while unknown points do not", () => {
  const result = predictMatchup(player,opponent,[row("a",{won:false,points:0,opponent_points:3}),row("b",{points:null,opponent_points:null})]);
  assert.ok(result);
  assert.equal(result.pointsSampleSize,1);
  assert.equal(result.expectedPoints,12/9);
  assert.equal(result.expectedOpponentPoints,15/9);
});

test("joint score prior is symmetric and normalized over legal pairs", () => {
  const d = predictMatchup(player,opponent)!.scoreDistribution;
  assert.deepEqual(d.outcomes.map(o=>[o.points,o.opponentPoints]),[[3,0],[2,0],[2,1],[1,2],[0,2],[0,3]]);
  assert.ok(Math.abs(d.outcomes.reduce((s,o)=>s+o.probability,0)-1)<1e-12);
  assert.ok(Math.abs(d.winProbability-0.5)<1e-12);
  assert.ok(Math.abs(d.expectedPoints-4/3)<1e-12);
  assert.equal(d.sampleSize,0);
});
test("joint scores exclude incomplete, impossible and contradictory outcomes", () => {
  const d = predictMatchup(player,opponent,[row("a"),row("b",{points:3,opponent_points:1}),row("c",{opponent_points:null}),row("d",{won:false})])!.scoreDistribution;
  assert.equal(d.sampleSize,1);
  assert.equal(d.evidenceWeight,1);
  assert.ok(d.outcomes.find(o=>o.points===2&&o.opponentPoints===1)!.probability>1/6);
  assert.ok(d.winProbability>0.5);
});

test("recency decay combines with skill weights without changing evidence counts", () => {
  const asOf = Date.parse("2026-01-01");
  const rows = [row("recent",{starts_at:new Date(asOf-86400000).toISOString()}),row("old",{starts_at:new Date(asOf-365*86400000).toISOString(),opponent_alias_external_id:"opponent"}),row("older",{starts_at:new Date(asOf-730*86400000).toISOString()})];
  const result = predictMatchup(player,opponent,rows,{asOf});
  assert.ok(result);
  assert.equal(result.sameLevelMatches,3);
  assert.equal(result.contributingMatches[1].weight,1);
  assert.equal(result.contributingMatches[2].weight,0.25);
  assert.ok(result.contributingMatches[0].recency > result.contributingMatches[1].recency);
  assert.ok(result.effectiveSampleSize <= 3);
  assert.equal(predictMatchup(player,opponent,rows,{asOf,halfLifeDays:null})!.evidenceWeight,4);
  assert.equal(predictMatchup(player,opponent,rows,{asOf,halfLifeDays:0}),null);
  assert.equal(predictMatchup(player,opponent,[],{asOf})!.winProbability,0.5);
});
