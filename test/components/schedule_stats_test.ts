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
let ScheduleScreen: typeof import("../../app/javascript/apa/ScheduleScreen.tsx").default;
let NextMatch: typeof import("../../app/javascript/apa/ScheduleScreen.tsx").NextMatch;
let StatsScreen: typeof import("../../app/javascript/apa/StatsScreen.tsx").default;
let HistoricalMatches: typeof import("../../app/javascript/apa/HistoricalMatches.tsx").default;
before(async () => {
  server = await createServer({ configFile: false, plugins: [routerBridge, react()], ssr: { noExternal: ["react-router-dom"] }, server: { middlewareMode: true, hmr: false, ws: false }, appType: "custom" });
  ({default: ScheduleScreen, NextMatch} = await server.ssrLoadModule("/app/javascript/apa/ScheduleScreen.tsx"));
  StatsScreen = (await server.ssrLoadModule("/app/javascript/apa/StatsScreen.tsx")).default;
  HistoricalMatches = (await server.ssrLoadModule("/app/javascript/apa/HistoricalMatches.tsx")).default;
});
after(async () => { await server?.close(); });
const render = <P extends object>(component: React.ComponentType<P>, props: P = {} as P) => renderToStaticMarkup(createElement(MemoryRouter, null, createElement(component, props)));
test("schedule starts loading without showing a false empty result", () => {
  const html = render(ScheduleScreen);
  assert.match(html, /Loading schedule/);
  assert.doesNotMatch(html, /No teams available|No confirmed final scores available/);
  assert.match(html, /Previous sessions/);
});
test("next match dashboard distinguishes loading from recent results", () => {
  const html = render(NextMatch);
  assert.match(html, /role="status">Loading schedule/);
  assert.match(html, /No confirmed final scores available/);
  assert.match(html, /href="\/matches"[^>]*>View match schedule/);
  assert.doesNotMatch(html, /No upcoming matches/);
});
test("historical schedule initially offers all three fixture filters", () => {
  const html = render(HistoricalMatches);
  assert.match(html, /Choose team/);
  assert.match(html, /Choose session/);
  assert.match(html, /<option value="all" selected="">All/);
  assert.match(html, /<option value="completed">Scored/);
  assert.match(html, /<option value="upcoming">Upcoming/);
  assert.doesNotMatch(html, /No matching fixtures/);
});
test("historical analytics omits fixture filters before selection", () => {
  const html = render(HistoricalMatches,{analytics:true});
  assert.match(html, /Previous sessions/);
  assert.doesNotMatch(html, /<label>Matches|Points \/ match|Loading session/);
});
test("statistics initially loads without presenting zero or missing-data totals", () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis,"localStorage");
  Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{getItem:()=>null}});
  try {
    const html = render(StatsScreen,{email:"synthetic@example.test"});
    assert.match(html, /role="status">Loading teams/);
    assert.match(html, /Previous sessions/);
    assert.match(html, /View archived team results/);
    assert.doesNotMatch(html, /No teams available yet|No confirmed scores available|Player performance/);
  } finally {
    if (descriptor) Object.defineProperty(globalThis,"localStorage",descriptor);
    else Reflect.deleteProperty(globalThis, "localStorage");
  }
});
