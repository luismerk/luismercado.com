import test from "node:test";
import assert from "node:assert/strict";
import {firstPutUpOptions} from "../../app/javascript/apa/liveMatchStrategy.ts";
const roster=(prefix: string)=>Array.from({length:6},(_,i)=>({id:prefix+i,name:prefix+i,skill_level:3}));
const players=roster("p"), opponents=roster("o");
test("neutral counters tie and honor availability and completed players",()=>{
 const rows=firstPutUpOptions(players,opponents,{ unavailable: ["p5"], required: [], completed: [{playerId:"p0",opponentId:"o0",own:3,away:0}] },new Map());
 assert.equal(rows.length,4);assert.ok(rows.every(r=>Math.abs(r.worst.margin-3)<1e-9&&r.counters.length===5&&r.completions===1));
});
test("illegal completed scores and impossible lineups yield no recommendation",()=>{
 assert.deepEqual(firstPutUpOptions(players,opponents,{ unavailable: [], required: [], completed: [{playerId:"p0",opponentId:"o0",own:3,away:3}] },new Map()),[]);
 assert.deepEqual(firstPutUpOptions(players,opponents,{ unavailable: ["p0","p1"], required: [], completed: [] },new Map()),[]);
});
test("strong counter lowers conditional margin",()=>{
 const predictions=new Map([["p0",new Map([["o0",{scoreDistribution:{outcomes:[{points:0,opponentPoints:3,probability:1}]}}]])]]);
 const rows=firstPutUpOptions(players,opponents,{ unavailable: [], required: [], completed: [] },predictions);
 const target=rows.find(r=>r.player.id==="p0");assert.ok(target);assert.equal(target.worst.opponent?.id,"o0");assert.ok(Math.abs(target.worst.margin+3)<1e-9);assert.notEqual(rows[0].player.id,"p0");
});

test("late match excludes counters that violate senior and skill limits",()=>{
 const own=[...players.slice(0,4),{...players[4],skill_level:6},{...players[5],skill_level:7}];
 const other=opponents.map((p,i)=>({...p,skill_level:[6,6,4,3,4,6][i]}));
 const completed=Array.from({length:4},(_,i)=>({playerId:"p"+i,opponentId:"o"+i,own:2,away:1}));
 const rows=firstPutUpOptions(own,other,{ unavailable: [], required: [], completed },new Map());
 assert.equal(rows.length,2);
 assert.ok(rows.every(r=>r.counters.length===1&&r.worst.opponent?.id==="o4"&&Math.abs(r.worst.margin-4)<1e-9));
});
test("duplicate completed player or opponent is rejected",()=>{
 const first={playerId:"p0",opponentId:"o0",own:2,away:1};
 for(const next of [{...first,opponentId:"o1"},{...first,playerId:"p1"}]) assert.deepEqual(firstPutUpOptions(players,opponents,{ unavailable: [], required: [], completed: [first,next] },new Map()),[]);
});
