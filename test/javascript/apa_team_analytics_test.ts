import test from "node:test";
import assert from "node:assert/strict";
import { summarizeResults,skillBreakdown } from "../../app/javascript/apa/teamAnalytics.ts";
test("team analytics preserve ties and empty averages",()=>{assert.equal(summarizeResults([]).average,null);assert.deepEqual(summarizeResults([{points:8,against:8,outcome:"T"},{points:10,against:5,outcome:"W"}]),{played:2,points:18,against:13,wins:1,losses:0,ties:1,average:9});});
test("skill groups use historical level and deduplicate selected team positions",()=>{const r={external_id:"1",team_external_id:"t",match_external_id:"m",match_position:1,skill_level:3,points:2,won:true};assert.deepEqual(skillBreakdown({m:{scores:[r,r,{...r,team_external_id:"other"},{...r,match_position:2,skill_level:4,points:1,won:false}]}},"t"),[{level:3,played:1,wins:1,points:2},{level:4,played:1,wins:0,points:1}]);});
