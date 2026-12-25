import test from "node:test";
import assert from "node:assert/strict";
import {firstPutUpOptions} from "../../app/javascript/apa/liveMatchStrategy.js";
const roster=prefix=>Array.from({length:6},(_,i)=>({id:prefix+i,name:prefix+i,skill_level:3}));
const players=roster("p"), opponents=roster("o");
test("neutral counters tie and honor availability and completed players",()=>{
 const rows=firstPutUpOptions(players,opponents,["p5"],[],[{playerId:"p0",opponentId:"o0",own:3,away:0}],new Map());
 assert.equal(rows.length,4);assert.ok(rows.every(r=>Math.abs(r.worst.margin-3)<1e-9&&r.counters.length===5&&r.completions===1));
});
test("illegal completed scores and impossible lineups yield no recommendation",()=>{
 assert.deepEqual(firstPutUpOptions(players,opponents,[],[],[{playerId:"p0",opponentId:"o0",own:3,away:3}],new Map()),[]);
 assert.deepEqual(firstPutUpOptions(players,opponents,["p0","p1"],[],[],new Map()),[]);
});
test("strong counter lowers conditional margin",()=>{
 const predictions=new Map([["p0",new Map([["o0",{scoreDistribution:{outcomes:[{points:0,opponentPoints:3,probability:1}]}}]])]]);
 const rows=firstPutUpOptions(players,opponents,[],[],[],predictions);
 const target=rows.find(r=>r.player.id==="p0");assert.equal(target.worst.opponent.id,"o0");assert.ok(Math.abs(target.worst.margin+3)<1e-9);assert.notEqual(rows[0].player.id,"p0");
});
