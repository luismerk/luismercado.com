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
