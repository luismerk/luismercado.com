import test from "node:test";
import assert from "node:assert/strict";
import {liveOptions,liveOutlook} from "../../app/javascript/apa/liveMatchStrategy.ts";
test("responses preserve legal completion and exclude played players",()=>{
 const players=[3,3,4,6,7,5].map((skill_level,id)=>({id,skill_level}));
 const result=liveOptions(players,{ unavailable: [], required: [], completed: [{playerId:3},{playerId:4}] },0,new Map());
 assert.deepEqual(result.map(r=>r.player.id).sort(),[0,1,2]);
});
test("must-play and availability constraints are respected",()=>{
 const players=[2,3,3,4,5,6].map((skill_level,id)=>({id,skill_level}));
 const result=liveOptions(players,{ unavailable: [5], required: [4], completed: [{playerId:0}] },0,new Map());
 assert.deepEqual(result.map(r=>r.player.id),[1,2,3,4]);
});

test("outlook includes actual results and fixes selected pairing",()=>{
 const players=[3,3,4,5,6].map((skill_level,id)=>({id,skill_level}));
 const completed=[{playerId:0,opponentId:0,own:3,away:0}];
 const p=liveOutlook(players,players,{ unavailable: [], required: [], completed },new Map());
 assert.ok(p);
 assert.ok(Math.abs(p.own-25/3)<1e-10);assert.ok(Math.abs(p.away-16/3)<1e-10);assert.equal(p.count,24);
 const fixed=liveOutlook(players,players,{ unavailable: [], required: [], completed, fixed: {playerId:1,opponentId:2} },new Map());
 assert.ok(fixed?.best);
 assert.equal(fixed.count,6);assert.deepEqual(fixed.best.pairs[0],{playerId:1,opponentId:2});
 assert.equal(liveOutlook(players,players,{ unavailable: [1], required: [], completed },new Map()),null);
});

test("live strategy ignores contradictory legacy estimates and agrees with joint scores",()=>{
 const players=[3,3,4,5,6].map((skill_level,id)=>({id,skill_level}));
 const prediction={expectedPoints:0,expectedOpponentPoints:3,scoreDistribution:{outcomes:[{points:2,opponentPoints:1,probability:1}]}};
 const predictions=new Map(players.map(p=>[p.id,new Map(players.map(o=>[o.id,prediction]))]));
 const result=liveOutlook(players,players,{ unavailable: [], required: [], completed: [], fixed: {playerId:1,opponentId:2} },predictions);
 assert.ok(result?.best);
 assert.equal(result.own,10);assert.equal(result.away,5);
 assert.equal(result.expectedPoints,10);assert.equal(result.expectedOpponentPoints,5);
 assert.equal(result.margin,5);assert.equal(result.best.margin,5);assert.equal(result.winProbability,1);
});
