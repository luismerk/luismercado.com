import type { ScoreObservation } from "../../app/javascript/types/apa.ts";
import test from "node:test";
import assert from "node:assert/strict";
import {backtestMatchups} from "../../app/javascript/apa/matchupBacktest.ts";
const row=(id: string,date: string,extra: Partial<ScoreObservation>={})=>({external_id:id,match_external_id:id,match_position:1,starts_at:date,skill_level:3,opponent_skill_level:4,won:true,points:2,opponent_points:1,...extra});
const splitAt=Date.parse("2026-02-01");
test("chronological evaluation excludes future and simultaneous evidence",()=>{
 const first=row("a","2026-01-01"),later=row("b","2026-02-01"),same=row("c","2026-01-01");
 const r=backtestMatchups([{rows:[later,first,same]}],{splitAt});
 const current=r.models[1];
 assert.equal(current.validation.count,2);
 assert.ok(Math.abs(current.validation.brier!-.25)<1e-12);
 assert.equal(current.test.count,1);
 assert.ok(current.test.brier!<.25);
 assert.ok(Math.abs(r.models[0].test.scoreLogLoss!-Math.log(6))<1e-12);
});
test("deduplicates official positions and rejects invalid outcomes",()=>{
 const a=row("a","2026-01-01");
 const r=backtestMatchups([{rows:[a,row("bad","2026-01-02",{points:3})]},{rows:[{...a,external_id:"reverse",won:false,points:1,opponent_points:2}]}],{splitAt});
 assert.equal(r.models[0].validation.count,1);assert.equal(r.skipped,2);
 assert.equal(r.models[0].test.brier,null);
 assert.ok(Math.abs(r.models[0].validation.exactScoreAccuracy!-1/6)<1e-12);
});

test("production replay matches the shared model and excludes later evidence", async () => {
 const {currentMatchupModel}=await import("../../app/javascript/apa/currentMatchupModel.ts");
 const own={alias_external_id:"a",opponent_alias_external_id:"b"};
 const target=row("target","2026-02-01",own);
 const earlier=row("earlier","2026-01-01",own);
 const population=row("population","2026-01-02",{alias_external_id:"c",opponent_alias_external_id:"d"});
 const future=row("future","2026-03-01",{alias_external_id:"e",opponent_alias_external_id:"f",points:0,opponent_points:3,won:false});
 const histories=[{rows:[earlier,target]},{rows:[population]},{rows:[future]}];
 const options={splitAt,evaluationIds:new Set([JSON.stringify(["target",1])]),configurations:[{name:"production",halfLifeDays:365,production:true}]};
 const result=backtestMatchups(histories,options).models[1].test;
 const model=currentMatchupModel({own:{scores:[earlier,target]},population:{scores:[population]},future:{scores:[future]}});
 const expected=model({alias_external_id:"a",skill_level:3},{alias_external_id:"b",skill_level:4},[earlier,target],[],splitAt)!;
 assert.equal(result.count,1);
 assert.ok(expected.scoreDistribution.historicalPrior);
 assert.ok(Math.abs(result.brier!-(expected.scoreDistribution.winProbability-1)**2)<1e-12);
 assert.deepEqual(result,backtestMatchups(histories.slice(0,2),options).models[1].test);
});
