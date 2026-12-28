import test from "node:test";
import assert from "node:assert/strict";
import { predictTwoSided } from "../../app/javascript/apa/twoSidedPrediction.ts";
const player={skill_level:3,alias_external_id:"a"},opponent={skill_level:4,alias_external_id:"b"};
const row={external_id:"1",match_external_id:"m",match_position:1,starts_at:"2025-01-01",skill_level:4,opponent_skill_level:3,points:0,opponent_points:3,won:false,opponent_alias_external_id:"a"};
const options={asOf:Date.parse("2025-02-01"),halfLifeDays:null};
test("opponent losses increase focal win probability",()=>{
 const d=predictTwoSided(player,opponent,{ ownRows: [], opponentRows: [row] },options)!.scoreDistribution;
 assert.ok(d.winProbability>.5);
 assert.equal(d.sampleSize,1);
});
test("shared match and future evidence are not counted twice",()=>{
 const own={...row,external_id:"2",skill_level:3,opponent_skill_level:4,points:3,opponent_points:0,won:true,opponent_alias_external_id:"b"};
 const d=predictTwoSided(player,opponent,{ ownRows: [own], opponentRows: [row,{...row,match_external_id:"future",starts_at:"2025-03-01"}] },options)!.scoreDistribution;
 assert.equal(d.sampleSize,1);
});
