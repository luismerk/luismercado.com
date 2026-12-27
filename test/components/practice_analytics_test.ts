import { practiceStatistics } from "../../app/javascript/apa/practiceStatistics.ts";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";
import react from "@vitejs/plugin-react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

let server: Awaited<ReturnType<typeof createServer>>;
let RollingTrends: typeof import("../../app/javascript/apa/PracticeScreen.tsx").RollingTrends;
let ConsistencyDetails: typeof import("../../app/javascript/apa/PracticeScreen.tsx").ConsistencyDetails;
let BreakDetails: typeof import("../../app/javascript/apa/PracticeScreen.tsx").BreakDetails;
let GameBallIcon: typeof import("../../app/javascript/apa/PracticeScreen.tsx").GameBallIcon;
let PracticeScreen: typeof import("../../app/javascript/apa/PracticeScreen.tsx").default;
before(async () => {
  server = await createServer({configFile:false,plugins:[react()],server:{middlewareMode:true,hmr: false, ws: false},appType:"custom"});
  ({default:PracticeScreen,RollingTrends,ConsistencyDetails,BreakDetails,GameBallIcon} = await server.ssrLoadModule("/app/javascript/apa/PracticeScreen.tsx"));
});
after(async()=>{await server?.close();});
const render = <P extends object>(component: React.ComponentType<P>, props: NoInfer<P> = {} as P)=>renderToStaticMarkup(createElement(component,props));
test("history icons distinguish both disciplines and omit unknown games",()=>{
  assert.match(render(GameBallIcon,{gameType:"eight_ball"}),/aria-label="8-ball"/);
  assert.match(render(GameBallIcon,{gameType:"nine_ball"}),/aria-label="9-ball"/);
  assert.equal(render(GameBallIcon,{gameType:"unknown"}),"");
});
test("practice sections show their own headings while loading",()=>{
  for(const [section,title] of [["play","Play"],["history","History"],["analytics","Analytics"],["settings","Settings"]] as const){
    const html=render(PracticeScreen,{section});
    assert.match(html,new RegExp("<h1>"+title+"</h1>"));
    assert.match(html,/Loading practice matches/);
    assert.doesNotMatch(html,/No matching practice records yet/);
  }
});
test("rolling trends show missing data rather than a fabricated chart",()=>{
  const html=render(RollingTrends,{rolling:[{size:25,rows:[]}],rollingMatches:[]});
  assert.match(html,/No recorded data for this metric/);
  assert.match(html,/0 racks in latest window/);
  assert.doesNotMatch(html,/<svg/);
});
test("rolling trends preserve zero rates and chart gaps",()=>{
  const html=render(RollingTrends,{rolling:[{size:25,rows:[{date:"2026-12-01",racks:1,winRate:0,innings:null,defenses:null,scratches:null,scratchRacks:0,pointsPerInning:null,nineRacks:0},{date:"2026-12-02",racks:2,winRate:null,innings:null,defenses:null,scratches:null,scratchRacks:0,pointsPerInning:null,nineRacks:0},{date:"2026-12-03",racks:3,winRate:50,innings:null,defenses:null,scratches:null,scratchRacks:0,pointsPerInning:null,nineRacks:0}]}],rollingMatches:[]});
  assert.match(html,/Rack win rate \(%\) over the last 3 qualifying racks/);
  assert.equal((html.match(/<circle /g)||[]).length,2);
  assert.doesNotMatch(html,/<line /);
});
test("consistency distinguishes zero wins from missing transitions",()=>{
  const html=render(ConsistencyDetails,{consistency:{...practiceStatistics([]).consistency,recentForm:[{size:10,racks:4,wins:0,winRate:0}],transitions:{afterWin:{racks:0,wins:0},afterLoss:{racks:3,wins:0}}}});
  assert.match(html,/Last 4 of 10 racks · 0 wins/);
  assert.match(html,/Win after a win: 0\/0/);
  assert.match(html,/Win after a loss: 0\/3/);
  assert.equal((html.match(/class="apa-practice-bar"/g)||[]).length,1);
});
test("break analytics separates actual lag and first break and excludes unknown breakers",()=>{
  const html=render(BreakDetails,{stats:{...practiceStatistics([]),breakKnown:3,games:5,breakResults:[],breakByDiscipline:[],breakAdvantage:null,lagWins:1,lagKnown:2,lagRate:50,firstBreakWins:2,firstBreakKnown:3,firstBreakRate:66.7}});
  assert.match(html,/Breaker recorded in 3 of 5 racks/);
  assert.match(html,/Actual lag wins: 1\/2/);
  assert.match(html,/First break: 2\/3/);
  assert.match(html,/Unknown breakers are excluded/);
  assert.doesNotMatch(html,/class="apa-practice-bar"/);
});
