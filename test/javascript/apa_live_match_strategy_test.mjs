import test from "node:test";
import assert from "node:assert/strict";
import {liveOptions,liveOutlook} from "../../app/javascript/apa/liveMatchStrategy.js";
test("responses preserve legal completion and exclude played players",()=>{
 const players=[3,3,4,6,7,5].map((skill_level,id)=>({id,skill_level}));
 const result=liveOptions(players,[],[],[{playerId:3},{playerId:4}],0,new Map());
 assert.deepEqual(result.map(r=>r.player.id).sort(),[0,1,2]);
});
test("must-play and availability constraints are respected",()=>{
 const players=[2,3,3,4,5,6].map((skill_level,id)=>({id,skill_level}));
 const result=liveOptions(players,[5],[4],[{playerId:0}],0,new Map());
 assert.deepEqual(result.map(r=>r.player.id),[1,2,3,4]);
});

test("outlook includes actual results and fixes selected pairing",()=>{
 const players=[3,3,4,5,6].map((skill_level,id)=>({id,skill_level}));
 const completed=[{playerId:0,opponentId:0,own:3,away:0}];
 const p=liveOutlook(players,players,[],[],completed,new Map());
 assert.equal(p.own,9);assert.equal(p.away,6);assert.equal(p.count,24);
 const fixed=liveOutlook(players,players,[],[],completed,new Map(),{playerId:1,opponentId:2});
 assert.equal(fixed.count,6);assert.deepEqual(fixed.best.pairs[0],{playerId:1,opponentId:2});
 assert.equal(liveOutlook(players,players,[1],[],completed,new Map()),null);
});
