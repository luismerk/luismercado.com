import test from "node:test";
import assert from "node:assert/strict";
import {predictionEvidence} from "../../app/javascript/apa/predictionEvidence.js";
test("prior and sparse evidence are explicit",()=>{assert.equal(predictionEvidence(), "No historical points evidence · Prior only");assert.match(predictionEvidence({scoreDistribution:{sampleSize:5,sameLevelSampleSize:0}}),/5 results · 0 same-SL · Low evidence/);assert.match(predictionEvidence({scoreDistribution:{sampleSize:4,sameLevelSampleSize:2}}),/Low evidence/);assert.doesNotMatch(predictionEvidence({scoreDistribution:{sampleSize:8,sameLevelSampleSize:3}}),/Low evidence/);});
