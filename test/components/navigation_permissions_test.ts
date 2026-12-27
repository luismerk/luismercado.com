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
let App: typeof import("../../app/javascript/apa/App.tsx").default;
let PoolApp: typeof import("../../app/javascript/pool/PoolApp.tsx").default;
before(async()=>{
  server=await createServer({configFile:false,plugins:[routerBridge,react()],ssr:{noExternal:["react-router-dom"]},server:{middlewareMode:true,hmr: false, ws: false},appType:"custom"});
  App=(await server.ssrLoadModule("/app/javascript/apa/App.tsx")).default;
  PoolApp=(await server.ssrLoadModule("/app/javascript/pool/PoolApp.tsx")).default;
});
after(async()=>{await server?.close();});
function render<P extends object>(component: React.ComponentType<P>,props: NoInfer<P>,path: string,theme="dark"){
  const globals={document:{querySelector:()=>({content:"synthetic-csrf"})},localStorage:{getItem:()=>theme},window:{matchMedia:()=>({matches:false})}};
  const descriptors=Object.fromEntries(Object.keys(globals).map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
  try{
    for(const [key,value] of Object.entries(globals))Object.defineProperty(globalThis,key,{configurable:true,value});
    return renderToStaticMarkup(createElement(MemoryRouter,{initialEntries:[path]},createElement(component,props)));
  }finally{
    for(const [key,descriptor] of Object.entries(descriptors)){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else Reflect.deleteProperty(globalThis,key);}
  }
}
const member={email:"synthetic@example.test",practiceOnly:false,admin:false,captainTools:false};
test("ordinary APA member sees team navigation but no captain or admin controls",()=>{
  const html=render(App,member,"/team");
  assert.match(html,/aria-label="Team navigation"/);
  assert.match(html,/data-tab="players"/);
  assert.doesNotMatch(html,/Lineup Planner|Administration|data-tab="practice"/);
});
test("captain sees lineup planner but not administration",()=>{
  const html=render(App,{...member,captainTools:true},"/team");
  assert.match(html,/Lineup Planner/);
  assert.doesNotMatch(html,/Administration/);
});
test("administrator sees collapsed administration menu and lineup access",()=>{
  const html=render(App,{...member,admin:true},"/team");
  assert.match(html,/Lineup Planner/);
  assert.match(html,/aria-expanded="false"/);
  assert.match(html,/Administration/);
});
test("practice-only account sees migration notice without league controls",()=>{
  const html=render(App,{...member,practiceOnly:true,admin:true,captainTools:true},"/practice");
  assert.match(html,/aria-label="Practice navigation"/);
  assert.match(html,/Practice has moved/);
  assert.match(html,/href="https:\/\/pool.luismercado.com\/">Open Pool Tracker/);
  assert.doesNotMatch(html,/data-tab="team"|Lineup Planner|Administration/);
});
test("APA signout uses method override and CSRF token",()=>{
  const html=render(App,member,"/team");
  assert.match(html,/<form action="\/logout" method="post"/);
  assert.match(html,/name="_method" value="delete"/);
  assert.match(html,/name="authenticity_token" value="synthetic-csrf"/);
});
test("pool navigation highlights history and excludes league tools",()=>{
  const html=render(PoolApp,{logoutPath:"/logout",logoutToken:"synthetic-token"},"/history");
  assert.match(html,/aria-label="Pool Tracker navigation"/);
  assert.match(html,/<h1>History<\/h1>/);
  assert.match(html,/aria-current="page"[^>]*href="\/history"|href="\/history"[^>]*aria-current="page"/);
  assert.doesNotMatch(html,/Lineup Planner|Administration/);
});
test("pool settings invitations are visible only to administrators",()=>{
  const props={logoutPath:"/logout",logoutToken:"synthetic-token"};
  assert.doesNotMatch(render(PoolApp,props,"/settings"),/Manage practice invitations/);
  assert.match(render(PoolApp,{...props,admin:true},"/settings"),/Manage practice invitations/);
});
test("pool theme toggle reflects stored theme and signout token",()=>{
  const props={logoutPath:"/logout",logoutToken:"synthetic-token"};
  assert.match(render(PoolApp,props,"/play","dark"),/aria-label="Switch to light mode"/);
  const html=render(PoolApp,props,"/play","light");
  assert.match(html,/aria-label="Switch to dark mode"/);
  assert.match(html,/name="authenticity_token" value="synthetic-token"/);
});
