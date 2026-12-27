import test from "node:test";
import assert from "node:assert/strict";
import { dashboardResults, dashboardContributions } from "../../app/javascript/apa/homeDashboard.ts";

test("dashboard counts only confirmed scores for selected team, including away wins", () => {
  const row = { external_id:"fixture", status:"COMPLETED", scored:true, home:{external_id:"other",name:"Other"}, away:{external_id:"mine",name:"Mine"}, scores:{home:4,away:9} };
  const results = dashboardResults({external_id:"mine",schedule:{matches:[row,{...row,scored:false},{...row,away:{external_id:"unrelated",name:"Unrelated"}}]}});
  assert.equal(results.length,1);
  assert.equal(results[0].outcome,"W");
  assert.equal(results[0].points,9);
});

test("player contributions exclude previous teams and duplicate evidence", () => {
  const row = {external_id:"1",team_external_id:"mine",alias_external_id:"a",points:2,won:true};
  const players = dashboardContributions({external_id:"mine",players:[{name:"A",alias_external_id:"a"},{name:"B",alias_external_id:"b"}]}, {one:{scores:[row,row,{...row,external_id:"2",team_external_id:"old"}]}});
  assert.equal(players[0].played,1);
  assert.equal(players[0].points,2);
  assert.equal(players[1].played,0);
});
