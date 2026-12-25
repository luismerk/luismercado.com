import test from "node:test";
import assert from "node:assert/strict";
import {drilldownRows} from "../../app/javascript/apa/playerProfileDrilldown.js";
import {filterProfileScores} from "../../app/javascript/apa/playerProfileFilters.js";
const rows=[{won:true,points:2,skill_level:3,opponent_skill_level:4,opponent_alias_external_id:"1",team_external_id:1},{won:false,points:0,skill_level:3,opponent_skill_level:5,opponent_alias_external_id:"2",team_external_id:1},{won:true,points:null,skill_level:4,opponent_skill_level:4,opponent_alias_external_id:"1",team_external_id:2}];
test("drilldowns match aggregate contributing rows",()=>{for(const [selection,expected] of [[{kind:"wins"},[rows[0],rows[2]]],[{kind:"losses"},[rows[1]]],[{kind:"points"},rows.slice(0,2)],[{kind:"skill",value:3},rows.slice(0,2)],[{kind:"opponentSkill",value:4},[rows[0],rows[2]]],[{kind:"opponent",value:"2"},[rows[1]]],[null,rows]])assert.deepEqual(drilldownRows(rows,selection),expected);});
test("drilldown preserves global filters and source rows",()=>{const filtered=filterProfileScores(rows,{team:"1"});assert.deepEqual(drilldownRows(filtered,{kind:"opponentSkill",value:4}),[rows[0]]);assert.deepEqual(drilldownRows(filtered,{kind:"skill",value:4}),[]);assert.equal(rows.length,3);});
