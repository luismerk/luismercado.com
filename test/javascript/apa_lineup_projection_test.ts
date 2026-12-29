import {test} from "node:test";
import assert from "node:assert/strict";
import {projectLineups,convolveScores,summarizeScores,formatProjectedScore,conditionalScorePath,neutral} from "../../app/javascript/apa/lineupProjection.ts";
function projectionOf(row: ReturnType<typeof projectLineups>[number]) {
 assert.ok("projection" in row);
 return row.projection;
}
const joint=(outcomes: [number, number, number][])=>({scoreDistribution:{outcomes:outcomes.map(([points,opponentPoints,probability])=>({points,opponentPoints,probability})),sampleSize:1,sameLevelSampleSize:1}});
test("evaluates each opponent exactly once per pairing",()=>{
 const own=[{player_ids:[1,2,3,4,5],total_skill:15}];
 const opp=[{player_ids:[1,2,3,4,5]}];
 const predictions=new Map(own[0].player_ids.map(id=>[id,new Map(opp[0].player_ids.map(other=>[other,joint([id===other?[3,0,1]:[0,3,1]])]))]));
 const p=projectionOf(projectLineups(own,opp,predictions)[0]);
 assert.equal(p.scenarios,120);assert.equal(p.average,3);assert.equal(p.best,15);assert.equal(p.worst,0);assert.equal(p.coverage,1);
});
test("missing evidence uses neutral prior; no opponent lineups preserves input",()=>{
 const own=[{player_ids:[1,2,3,4,5],total_skill:15}];
 assert.equal(projectLineups(own,[],new Map()),own);
 const p=projectionOf(projectLineups(own,[{player_ids:[1,2,3,4,5]}],new Map())[0]);
 assert.ok(Math.abs(p.average-20/3)<1e-10);assert.equal(p.coverage,0);
});

test("projects both sides over identical pairing scenarios",()=>{
 const own=[{player_ids:[1,2,3,4,5],total_skill:15}];
 const opp=[{player_ids:[1,2,3,4,5]}];
 const predictions=new Map(own[0].player_ids.map(id=>[id,new Map(opp[0].player_ids.map(other=>[other,joint([[2,0,.5],[2,1,.5]])]))]));
 const p=projectionOf(projectLineups(own,opp,predictions)[0]);
 assert.equal(p.average,10);assert.equal(p.opponentAverage,2.5);
 assert.ok(Math.abs(projectionOf(projectLineups(own,opp,new Map())[0]).opponentAverage-20/3)<1e-10);
});

test("ranks by margin and retains legal best pairing",()=>{
 const own=[{player_ids:[1,2,3,4,5],total_skill:15},{player_ids:[6,7,8,9,10],total_skill:15}];
 const opp=[{player_ids:[1,2,3,4,5]}];
 const predictions=new Map(own.flatMap(l=>l.player_ids.map(id=>[id,new Map(opp[0].player_ids.map(other=>[other,joint(id<=5?[[2,1,1]]:[[2,0,.875],[0,2,.125]])]))])));
 const result=projectLineups(own,opp,predictions);
 assert.equal(result[0].player_ids[0],6);assert.equal(projectionOf(result[0]).margin,7.5);assert.equal(projectionOf(result[0]).favorable,120);assert.equal(new Set(projectionOf(result[0]).bestPairing!.opponentIds).size,5);
 assert.equal(projectLineups(own,opp,predictions,"points")[0].player_ids[0],1);
});

test("deterministic legal outcomes convolve to integer team scores",()=>{
 const d=convolveScores(Array.from({length:5},()=>[{points:2,opponentPoints:1,probability:1}]));
 assert.equal(d[16*10+5],1);
 assert.equal(d.reduce((a,b)=>a+b,0),1);
});
test("neutral team probabilities normalize and are symmetric",()=>{
 const own=[{player_ids:[1,2,3,4,5],total_skill:15}];
 const p=projectionOf(projectLineups(own,own,new Map(),"win")[0]);
 assert.ok(Math.abs(p.winProbability+p.tieProbability+p.lossProbability-1)<1e-10);
 assert.ok(Math.abs(p.winProbability-p.lossProbability)<1e-10);
 assert.ok(p.mostLikelyScore.every(Number.isInteger));
});

test("legacy-only evidence cannot change joint rankings or coverage",()=>{
 const own=[{player_ids:[1,2,3,4,5],total_skill:15}];
 const legacy = {expectedPoints:3,expectedOpponentPoints:0,pointsSampleSize:99,scoreDistribution:undefined};
 const predictions=new Map(own[0].player_ids.map(id=>[id,new Map(own[0].player_ids.map(other=>[other,legacy]))]));
 const p=projectionOf(projectLineups(own,own,predictions)[0]);
 assert.ok(Math.abs(p.average-p.expectedPoints)<1e-10);
 assert.ok(Math.abs(p.opponentAverage-p.expectedOpponentPoints)<1e-10);
 assert.equal(p.coverage,0);assert.equal(p.sameLevelCoverage,0);
});

test("equally probable team scores are all displayed without favoring either side",()=>{
 const scores=new Float64Array(256);
 scores[16*7+8]=.4;scores[16*8+7]=.4;scores[16*7+7]=.2;
 const p=summarizeScores(scores,1);
 assert.deepEqual(p.mostLikelyScores,[[7,8],[8,7]]);
 assert.equal(formatProjectedScore(p.mostLikelyScores,p.expectedPoints,p.expectedOpponentPoints),"7 – 8 / 8 – 7 (7.40 – 7.40)");
 assert.equal(formatProjectedScore([[10,5]],10,5),"10 – 5 (10.00 – 5.00)");
});
test("nearby but unequal probabilities do not become tied modes",()=>{
 const scores=new Float64Array(256);scores[16*7+8]=.499999;scores[16*8+7]=.500001;
 assert.deepEqual(summarizeScores(scores,1).mostLikelyScores,[[8,7]]);
});

test("retained scenarios use actual legal opponents and consistent scores",()=>{
 const ids=[1,2,3,4,5];
 const own=[{player_ids:ids,total_skill:15}];
 const predictions=new Map(ids.map(id=>[id,new Map(ids.map(other=>[other,joint([id===other?[3,0,1]:[0,3,1]])]))]));
 const p=projectionOf(projectLineups(own,own,predictions)[0]);
 for(const pairing of [p.bestPairing,p.worstPairing,p.representativePairing]){
  assert.ok(pairing);
  assert.deepEqual([...pairing.opponentIds].sort(),ids);
  const points=3*ids.filter((id,i)=>id===pairing.opponentIds[i]).length;
  assert.equal(pairing.score,points);
  assert.equal(pairing.opponentScore,15-points);
  assert.deepEqual(pairing.mostLikelyScores,[[points,15-points]]);
 }
 assert.equal(p.bestPairing!.score,15);
 assert.equal(p.worstPairing!.score,0);
 assert.equal(p.representativePairing!.score,3);
});

test("conditional path selects the highest probability combination for the target", () => {
  const first = joint([[3,0,.8],[0,3,.2]]).scoreDistribution.outcomes;
  const second = joint([[3,0,.6],[0,3,.4]]).scoreDistribution.outcomes;
  assert.deepEqual(conditionalScorePath([first,second],[3,3]), [first[0],second[1]]);
  assert.equal(conditionalScorePath([first,second],[2,2]), null);
});
test("neutral five-match path sums to the modal team score", () => {
  const distributions = Array.from({length:5},()=>neutral);
  const target = summarizeScores(convolveScores(distributions),1).mostLikelyScore;
  const path = conditionalScorePath(distributions,target);
  assert.ok(path);
  assert.equal(path.length,5);
  assert.deepEqual([path.reduce((s,o)=>s+o.points,0),path.reduce((s,o)=>s+o.opponentPoints,0)],target);
});

test("equal projections retain distinct pairing examples", () => {
  const lineup = {player_ids:[1,2,3,4,5],total_skill:15};
  const p = projectionOf(projectLineups([lineup],[lineup],new Map())[0]);
  const pairings = [p.bestPairing,p.representativePairing,p.worstPairing];
  assert.equal(new Set(pairings.map(pairing=>pairing?.opponentIds.join(","))).size,3);
  assert.equal(p.bestMargin,p.worstMargin);
});
