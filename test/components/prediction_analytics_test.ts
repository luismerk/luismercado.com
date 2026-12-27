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
const components: Partial<Record<ComponentName, React.ComponentType<Record<string, unknown>>>> = {};
const componentNames = ["TeamScreen","PredictionAnalyticsScreen","DatasetCoveragePanel","PlayerEvidencePanel","BacktestPanel"] as const;
type ComponentName = typeof componentNames[number];
before(async()=>{
  server=await createServer({configFile:false,plugins:[routerBridge,react()],ssr:{noExternal:["react-router-dom"]},server:{middlewareMode:true,hmr: false, ws: false},appType:"custom"});
  for(const name of componentNames){
    components[name]=(await server.ssrLoadModule("/app/javascript/apa/"+name+".tsx")).default;
  }
});
after(async()=>{await server?.close();});
const render=(name: ComponentName,props: Record<string, unknown>={})=>{ const component = components[name]; assert.ok(component); return renderToStaticMarkup(createElement(MemoryRouter,null,createElement(component,props))); };
test("team overview waits for snapshot before reporting roster totals",()=>{
  const html=render("TeamScreen");
  assert.match(html,/role="status">Loading teams/);
  assert.doesNotMatch(html,/No teams available yet|Average SL|Skill range/);
});
test("prediction analytics waits for evidence before offering model evaluation",()=>{
  const html=render("PredictionAnalyticsScreen");
  assert.match(html,/Loading historical evidence/);
  assert.match(html,/Back to lineup planner/);
  assert.doesNotMatch(html,/Optimize model|Run historical backtest/);
});
test("dataset coverage explicitly reports unavailable focused evidence",()=>{
  const html=render("DatasetCoveragePanel",{broad:{eligible:10}});
  assert.match(html,/Focused coverage is not available yet/);
  assert.doesNotMatch(html,/Quality exclusions/);
});
test("dataset coverage distinguishes scope exclusions from quality failures",()=>{
  const html=render("DatasetCoveragePanel",{broad:{stored:12,eligible:10,excluded:2},focused:{stored:6,eligible:5,excluded:1}});
  assert.match(html,/<td>Valid dated matches<\/td><td>10<\/td><td>5<\/td><td>50.0%/);
  assert.match(html,/<strong>5<\/strong> valid individual matches outside the focused scope/);
  assert.match(html,/Scope exclusions are not data-quality failures/);
});
test("empty datasets avoid dividing by zero",()=>{
  const html=render("DatasetCoveragePanel",{broad:{},focused:{}});
  assert.match(html,/<td>Stored matches<\/td><td>0<\/td><td>0<\/td><td>—/);
  assert.doesNotMatch(html,/NaN|Infinity/);
});
test("empty player evidence disables pagination and avoids false import failures",()=>{
  const html=render("PlayerEvidencePanel",{history:{},roster:[],storedPlayers:[]});
  assert.match(html,/0 identified players · 0 with results · 0 match appearances/);
  assert.match(html,/Page 1 of 1/);
  assert.match(html,/<button type="button" disabled="">Previous/);
  assert.match(html,/<button type="button" disabled="">Next/);
  assert.match(html,/Absence of results does not establish an import failure/);
});
test("backtest displays coverage and exclusions without claiming unrun results",()=>{
  const html=render("BacktestPanel",{teams:[],normalizedHistory:{},coverage:{stored:12,eligible:10,excluded:2,invalid_date:2}});
  assert.match(html,/Normalized database matches: 12 · Eligible: 10 · Excluded: 2/);
  assert.match(html,/invalid date: 2/);
  assert.match(html,/Run historical backtest/);
  assert.match(html,/Optimize model/);
  assert.doesNotMatch(html,/Validation-ranked configurations|Test cutoff:/);
});
