import test from "node:test";
import assert from "node:assert/strict";
import {predictionEvidence} from "../../app/javascript/apa/predictionEvidence.ts";
test("prior and sparse evidence are explicit",()=>{assert.equal(predictionEvidence(), "No historical points evidence · Prior only");assert.match(predictionEvidence({scoreDistribution:{sampleSize:5,sameLevelSampleSize:0}}),/5 results · 0 same-SL · Low evidence/);assert.match(predictionEvidence({scoreDistribution:{sampleSize:4,sameLevelSampleSize:2}}),/Low evidence/);assert.doesNotMatch(predictionEvidence({scoreDistribution:{sampleSize:8,sameLevelSampleSize:3}}),/Low evidence/);});

import {predictMatchup} from "../../app/javascript/apa/matchupPrediction.ts";
test("joint-score evidence excludes incomplete results from effective N and direct counts",()=>{
 const player={skill_level:3},opponent={skill_level:4,alias_external_id:"o"};
 const row={skill_level:3,opponent_skill_level:4,opponent_alias_external_id:"o",won:true,points:2,opponent_points:1};
 const p=predictMatchup(player,opponent,[{...row,external_id:"1"},{...row,external_id:"2",opponent_points:null},{...row,external_id:"3",opponent_alias_external_id:"other"}]);
 assert.ok(p);
 assert.equal(p.sampleSize,3);
 assert.equal(p.scoreDistribution.sampleSize,2);
 assert.equal(p.scoreDistribution.directSampleSize,1);
 assert.equal(p.scoreDistribution.effectiveSampleSize,1.8);
 assert.match(predictionEvidence(p),/effective N 1.8 · 1 direct same-SL/);
});
