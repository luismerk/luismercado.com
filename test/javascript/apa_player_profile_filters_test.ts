import test from "node:test";
import assert from "node:assert/strict";
import {filterProfileScores} from "../../app/javascript/apa/playerProfileFilters.ts";
const rows=[{external_id:"1",session_name:"Fall",team_external_id:"1",skill_level:3,opponent_skill_level:4},{external_id:"row",session_name:"Fall",team_external_id:"2",skill_level:3,opponent_skill_level:5},{external_id:"row",session_name:"Spring",team_external_id:"3",skill_level:4,opponent_skill_level:4}];
test("filters combine without changing source rows",()=>{assert.deepEqual(filterProfileScores(rows,{session:"Fall",team:"1",skill:"3",opponentSkill:"4"}),[rows[0]]);assert.deepEqual(filterProfileScores(rows,{team:"1",skill:"4"}),[]);assert.deepEqual(filterProfileScores(rows),rows);assert.equal(rows.length,3);});
test("team identity and opponent skill are independent",()=>{assert.deepEqual(filterProfileScores(rows,{team:"2"}),[rows[1]]);assert.deepEqual(filterProfileScores(rows,{opponentSkill:"4"}),[rows[0],rows[2]]);});
