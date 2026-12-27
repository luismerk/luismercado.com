import test from "node:test";
import assert from "node:assert/strict";
import { matchScoreRows } from "../../app/javascript/apa/matchDetails.ts";
test("match details show only selected team and fixture, sorted and deduplicated",()=>{
  const row={external_id:"score",match_external_id:"m",team_external_id:"t",match_position:2};
  const evidence={m:{scores:[row,row,{...row,match_position:1},{...row,team_external_id:"other"},{...row,match_external_id:"other"},{...row,match_position:6}]}};
  assert.deepEqual(matchScoreRows(evidence,"t","m").map(r=>r.match_position),[1,2]);
  assert.deepEqual(matchScoreRows(evidence,"unknown","m"),[]);
});
