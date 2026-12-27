import test from "node:test";
import assert from "node:assert/strict";
import {auditPlayerEvidence} from "../../app/javascript/apa/playerEvidenceAudit.ts";
test("groups memberships by verified alias, deduplicates perspectives and preserves zero evidence",()=>{
  const row={external_id:"1",alias_external_id:"a",player_name:"A",match_external_id:"m",match_position:1,skill_level:3,opponent_skill_level:4,starts_at:"2026-01-01"};
  const players=auditPlayerEvidence({m:{scores:[row,{...row,player_external_id:"another"},{...row,match_position:2,skill_level:4}]}},[{external_id:"team",name:"Team",players:[{alias_external_id:"a",name:"A",skill_level:3},{alias_external_id:"b",name:"B",skill_level:4}]}],[{alias_external_id:"c",name:"C"}]);
  const a=players.find(p=>p.alias==="a");
  assert.ok(a);
  assert.equal(a.total,2);
  assert.equal(a.roster[0].relevant,1);
  assert.equal(a.byPair["[3,4]"],1);
  assert.equal(players.find(p=>p.alias==="b")!.roster[0].relevant,0);
  assert.equal(players.find(p=>p.alias==="c")!.total,0);
});
