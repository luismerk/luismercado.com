import test from "node:test";
import assert from "node:assert/strict";
import { predictMatchup } from "../../app/javascript/apa/matchupPrediction.ts";
import { backtestMatchups } from "../../app/javascript/apa/matchupBacktest.ts";
const player={skill_level:3},opponent={skill_level:4,alias_external_id:"a"};
const rows=[4,5,6,7,4].map((sl,i)=>({external_id:String(i),match_external_id:String(i),match_position:1,starts_at:"2025-01-01",skill_level:3,opponent_skill_level:sl,opponent_alias_external_id:i===4?"a":"b",points:3,opponent_points:0,won:true}));
test("distance decay preserves exact and direct weights",()=>{
 const weights=(options: Parameters<typeof predictMatchup>[3])=>predictMatchup(player,opponent,rows,options)!.contributingMatches.map(r=>r.baseWeight);
 assert.deepEqual(weights({}),[1,.25,.0625,.015625,2]);
 assert.deepEqual(weights({skillDistanceDecay:.5}),[1,.5,.25,.125,2]);
 assert.equal(predictMatchup(player,opponent,rows,{skillDistanceDecay:2}),null);
});
test("backtest includes distance candidates",()=>{
 const r=backtestMatchups([{rows}],{splitAt:Date.parse("2026-01-01")});
 assert.equal(r.models.filter(m=>m.model.skillDistanceDecay!=null).length,6);
 assert.throws(()=>backtestMatchups([],{splitAt:0,configurations:[{name:"invalid",halfLifeDays:365,skillDistanceDecay:2}]}),/Invalid skill distance/);
});
