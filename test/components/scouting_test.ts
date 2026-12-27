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
let TeamSelect: typeof import("../../app/javascript/apa/TeamSelect.tsx").default;
let OpponentComparison: typeof import("../../app/javascript/apa/OpponentComparison.tsx").default;
let MatchupMatrix: typeof import("../../app/javascript/apa/MatchupMatrix.tsx").default;
before(async () => {
  server = await createServer({ configFile: false, plugins: [routerBridge, react()], ssr: { noExternal: ["react-router-dom"] }, server: { middlewareMode: true, hmr: false, ws: false }, appType: "custom" });
  TeamSelect = (await server.ssrLoadModule("/app/javascript/apa/TeamSelect.tsx")).default;
  OpponentComparison = (await server.ssrLoadModule("/app/javascript/apa/OpponentComparison.tsx")).default;
  MatchupMatrix = (await server.ssrLoadModule("/app/javascript/apa/MatchupMatrix.tsx")).default;
});
after(async () => { await server?.close(); });
const render = <P extends object>(component: React.ComponentType<P>, props: NoInfer<P> = {} as P) => renderToStaticMarkup(createElement(MemoryRouter, null, createElement(component, props)));
const players = [{external_id:"1", id:"1", name:"Player A", skill_level:3}];
const team = {external_id:"10", name:"Our team", players, last_seen_at:"2026-12-01", in_latest_sync:true};
const match = {external_id:"match",home:{external_id:"10",name:"Our team"}, away:{external_id:"20", name:"Other team"}};
const other = {name:"Other team", players:[{external_id:"2", name:"Player B", skill_level:4}]};
const withOpponent = {...team, opponent_rosters:{"20":other}};
test("team selector groups current and historical teams and restores selection", () => {
  const html = render(TeamSelect,{id:"team",teams:[team,{external_id:"20",name:"Old team",in_latest_sync:false}],selectedId:"20",onChange(){}});
  assert.match(html, /<optgroup label="Returned in latest sync">/);
  assert.match(html, /<optgroup label="Previously synchronized">/);
  assert.match(html, /<option value="20" selected="">Old team/);
});
test("team selector omits empty groups and associates custom label", () => {
  const html = render(TeamSelect,{id:"team",label:"Select roster",teams:[team],selectedId:"10",onChange(){}});
  assert.match(html, /<label for="team">Select roster/);
  assert.doesNotMatch(html, /Previously synchronized/);
});
test("opponent comparison distinguishes missing roster from empty history", () => {
  const html = render(OpponentComparison,{team,match});
  assert.match(html, /No synchronized opponent roster/);
  assert.match(html, /No finalized team match retrieval recorded yet/);
  assert.match(html, /Missing data is not a loss/);
});
test("opponent comparison displays valid statistics and rejects inconsistent totals", () => {
  const own = {...withOpponent, player_statistics:{players:[{external_id:"1",name:"Player A",matches_played:4,matches_won:3}]}, opponent_rosters:{"20":{...other,player_statistics:[{external_id:"2",name:"Player B",matches_played:2,matches_won:3}]}}};
  const html = render(OpponentComparison,{team:own,match});
  assert.match(html, /<td>3\/4<\/td><td>75%<\/td>/);
  assert.match(html, /<td>Player B<\/td><td>4<\/td><td>—<\/td><td>—<\/td>/);
});
test("opponent rate limit is explicitly reported", () => {
  const html = render(OpponentComparison,{team:{...team,opponent_rosters:{"20":{sync_status:"rate_limited"}}},match});
  assert.match(html, /APA rate limited the opponent request/);
});
test("matchup matrix distinguishes missing opponents and missing available players", () => {
  assert.match(render(MatchupMatrix,{team,match,players}), /No synchronized opponent players/);
  assert.match(render(MatchupMatrix,{team:withOpponent,match,players:[]}), /No available players/);
});
test("matchup matrix marks absent evidence without inventing scores", () => {
  const html = render(MatchupMatrix,{team:withOpponent,match,players});
  assert.match(html, /data-tone="unknown" data-empty="true"/);
  assert.match(html, /Player A versus Player B: No evidence, 0 matches/);
  assert.match(html, /aria-pressed="true">Points/);
});
