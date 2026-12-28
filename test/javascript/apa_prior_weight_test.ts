import test from "node:test";
import assert from "node:assert/strict";
import { predictMatchup } from "../../app/javascript/apa/matchupPrediction.ts";
import { predictTwoSided } from "../../app/javascript/apa/twoSidedPrediction.ts";
const player={skill_level:3},opponent={skill_level:4};
const rows=[{external_id:"1",match_external_id:"m",match_position:1,starts_at:"2025-01-01",skill_level:3,opponent_skill_level:4,points:3,opponent_points:0,won:true}];
test("prior strength shrinks toward neutral and default is unchanged",()=>{
 const p=(w: number | undefined)=>predictMatchup(player,opponent,rows,{priorWeight:w})!.scoreDistribution.winProbability;
 assert.ok(Math.abs(p(2)-2/3)<1e-12);
 assert.ok(p(2)>p(8)&&p(8)>p(32));
 assert.equal(p(undefined),p(8));
 assert.equal(predictMatchup(player,opponent,rows,{priorWeight:0}),null);
 const prediction = predictTwoSided(player,opponent,{ ownRows: rows, opponentRows: [] },{priorWeight:2});
 assert.ok(prediction);
 assert.equal(prediction.scoreDistribution.winProbability,p(2));
});
