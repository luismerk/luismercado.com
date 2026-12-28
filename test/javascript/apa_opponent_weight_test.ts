import test from "node:test";
import assert from "node:assert/strict";
import { predictTwoSided } from "../../app/javascript/apa/twoSidedPrediction.ts";
import { backtestMatchups } from "../../app/javascript/apa/matchupBacktest.ts";
const player={skill_level:3,alias_external_id:"a"},opponent={skill_level:4,alias_external_id:"b"};
const own={external_id:"1",match_external_id:"m",match_position:1,starts_at:"2025-01-01",skill_level:3,opponent_skill_level:4,points:3,opponent_points:0,won:true,opponent_alias_external_id:"b"};
const reverse={...own,external_id:"2",match_external_id:"n",skill_level:4,opponent_skill_level:3,opponent_alias_external_id:"c"};
test("opponent multiplier affects only unique reverse evidence",()=>{
 const p=(w: number | undefined)=>predictTwoSided(player,opponent,{ ownRows: [own], opponentRows: [reverse,{...reverse,match_external_id:"m"}] },{opponentWeight:w});
 assert.equal(p(0)!.scoreDistribution.evidenceWeight,2);
 assert.equal(p(.5)!.scoreDistribution.evidenceWeight,2.5);
 assert.equal(p(1)!.scoreDistribution.evidenceWeight,3);
 assert.equal(p(2)!.scoreDistribution.evidenceWeight,4);
 assert.equal(p(undefined)!.scoreDistribution.winProbability,p(1)!.scoreDistribution.winProbability);
 assert.ok(p(0)!.scoreDistribution.winProbability>p(2)!.scoreDistribution.winProbability);
 assert.equal(p(-1),null);
});
test("backtest exposes four opponent weight candidates",()=>{
 const r=backtestMatchups([{rows:[own]}],{splitAt:Date.parse("2026-01-01")});
 assert.equal(r.models.filter(m=>m.model.opponentWeight!=null).length,4);
 assert.throws(()=>backtestMatchups([],{splitAt:0,configurations:[{name:"invalid",halfLifeDays:365,opponentWeight:-1}]}),/Invalid opponent weight/);
});
