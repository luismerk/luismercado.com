import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";
import react from "@vitejs/plugin-react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { MemoryRouter } = require("react-router-dom");
const routerBridge: import("vite").Plugin = {
  name: "test-router-commonjs-bridge",
  enforce: "pre",
  resolveId(id) { if (id === "react-router-dom") return "\0test-router-bridge"; },
  load(id) {
    if (id !== "\0test-router-bridge") return;
    return `import { createRequire } from "node:module";\nconst router = createRequire(${JSON.stringify(import.meta.url)})("react-router-dom");\n${Object.keys(require("react-router-dom")).filter(key => /^[A-Za-z_$][\w$]*$/.test(key) && key !== "default" && key !== "__esModule").map(key => "export const " + key + " = router[" + JSON.stringify(key) + "];").join("\n")}`;
  }
};

let server: Awaited<ReturnType<typeof createServer>>;
let DataManagementScreen: typeof import("../../app/javascript/apa/DataManagementScreen.tsx").default;
let DataCoverage: typeof import("../../app/javascript/apa/DataCoverage.tsx").default;
let HistoryIntegrityPanel: typeof import("../../app/javascript/apa/HistoryIntegrityPanel.tsx").default;
let HistoryTemporalPanel: typeof import("../../app/javascript/apa/HistoryTemporalPanel.tsx").default;
before(async()=>{
  server=await createServer({configFile:false,plugins:[routerBridge,react()],ssr:{noExternal:["react-router-dom"]},server:{middlewareMode:true,hmr: false, ws: false},appType:"custom"});
  for(const name of ["DataManagementScreen","DataCoverage","HistoryIntegrityPanel","HistoryTemporalPanel"]){
    const component=(await server.ssrLoadModule("/app/javascript/apa/"+name+".tsx")).default;
    if(name==="DataManagementScreen")DataManagementScreen=component;
    if(name==="DataCoverage")DataCoverage=component;
    if(name==="HistoryIntegrityPanel")HistoryIntegrityPanel=component;
    if(name==="HistoryTemporalPanel")HistoryTemporalPanel=component;
  }
});
after(async()=>{await server?.close();});
const render = <P extends object>(component: React.ComponentType<P>, props: NoInfer<P> = {} as P)=>renderToStaticMarkup(createElement(MemoryRouter,null,createElement(component,props)));
const data={imported_matches:3,eligible_matches:5,missing_schedules:[],bye_matches:1,partial_matches:0,pending_matches:0,unresolved_matches:[],sessions:[{id:"1",name:"Complete session",imported:3,eligible:3,failed:0},{id:"2",name:"Incomplete session",imported:0,eligible:2,failed:1}]};
const coverageDefaults = {syncing:false,onTeams(){},onHistory(){},onRetry(){},onMatch(){},onPartial(){}};
const coverage={ready:1,total:2,missing:[{name:"Other team",ready:false}]};
test("management does not expose synchronization controls before authorization is known",()=>{
  const html=render(DataManagementScreen);
  assert.match(html,/Loading APA data/);
  assert.match(html,/APA synchronization/);
  assert.doesNotMatch(html,/Sync APA data|APA authorization token/);
});
test("diagnostics offers read-only audit without exposing synchronization",()=>{
  const html=render(DataManagementScreen,{diagnostics:true});
  assert.match(html,/<h1>Diagnostics/);
  assert.match(html,/Run data integrity audit/);
  assert.match(html,/No APA token required/);
  assert.doesNotMatch(html,/APA synchronization/);
});
test("integrity audit does not present unrequested zero results",()=>{
  const html=render(HistoryIntegrityPanel);
  assert.match(html,/Run data integrity audit/);
  assert.doesNotMatch(html,/Stored players|Import completeness|Team score reconciliation/);
});
test("coverage hides absent data and defaults to incomplete sessions",()=>{
  assert.equal(render(DataCoverage,{...coverageDefaults,snapshot:{teams:[]},coverage}),"");
  const html=render(DataCoverage,{...coverageDefaults,snapshot:{teams:[],data_coverage:data},coverage});
  assert.match(html,/Incomplete session/);
  assert.doesNotMatch(html,/>Complete session</);
  assert.match(html,/Missing opponent rosters \(1\)/);
  assert.match(html,/Other team/);
  assert.doesNotMatch(html,/Fill roster gaps/);
});
test("coverage deduplicates aliases and distinguishes missing identity",()=>{
  const player={alias_external_id:"1",name:"Known player"};
  const snapshot={data_coverage:data,teams:[{external_id:"team",name:"Team",in_latest_sync:true,players:[player,{external_id:"2",name:"Unlinked player"}],opponent_rosters:{"3":{players:[player]}}}],history_evidence:{a:{scores:[{external_id:"score",alias_external_id:"1"}]}}};
  const html=render(DataCoverage,{...coverageDefaults,snapshot,coverage});
  assert.match(html,/Roster players with history<\/small><strong>1\/2/);
  assert.match(html,/Unlinked player · identity unavailable/);
  assert.match(html,/Roster players without imported results \(1\)/);
});
test("authorized recovery controls are disabled during synchronization",()=>{
  const html=render(DataCoverage,{...coverageDefaults,snapshot:{teams:[],data_coverage:data,sync_available:true},coverage,syncing:true});
  assert.match(html,/<button disabled="">Fill roster gaps/);
  assert.match(html,/<button disabled="">Fill history gaps/);
  assert.match(html,/<button type="button" disabled="">Recover all partial imports/);
});
test("temporal audit labels duplicate groups as candidates, not confirmed errors",()=>{
  const row={home:"Home",away:"Away",id:"1",session:"Fall",session_id:"2",positions:5,starts_at:null,imported_at:null,failure:null};
  const data={counts:{},repeated_match_ids:[[row]],identical_score_groups:[],future_scored:[],future_session_scored:[],imported_before_start:[],failed_matches:[]};
  assert.equal(render(HistoryTemporalPanel,{}),"");
  const html=render(HistoryTemporalPanel,{data});
  assert.match(html,/candidates, not confirmed duplicates/);
  assert.match(html,/Repeated official match IDs \(1\)/);
  assert.match(html,/Candidate group 1/);
  assert.match(html,/Home vs Away \(1\)/);
});
