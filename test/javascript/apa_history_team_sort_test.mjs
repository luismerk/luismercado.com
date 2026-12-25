import test from "node:test";
import assert from "node:assert/strict";
import { sortHistoryTeams } from "../../app/javascript/apa/historyTeamSort.js";
const teams=[{name:"Zeta",session_year:2026,session_external_id:"10",external_id:"1"},{name:"Alpha",session_year:2026,session_external_id:"10",external_id:"2"},{name:"Alpha",session_year:2025,session_external_id:"9",external_id:"3"},{name:"Beta",session_year:2026,session_external_id:"11",external_id:"4"}];
test("default newest session then alphabetical team",()=>assert.deepEqual(sortHistoryTeams(teams).map(t=>t.external_id),["4","2","1","3"]));
test("team sort keeps newest sessions first within names",()=>assert.deepEqual(sortHistoryTeams(teams,"team","asc").map(t=>t.external_id),["2","3","4","1"]));
test("ascending session retains alphabetical names",()=>assert.deepEqual(sortHistoryTeams(teams,"session","asc").map(t=>t.external_id),["3","2","1","4"]));
test("descending team",()=>assert.deepEqual(sortHistoryTeams(teams,"team","desc").map(t=>t.external_id),["1","4","2","3"]));
