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
let TeamLineups: typeof import("../../app/javascript/apa/LineupsScreen.tsx").TeamLineups;
before(async () => {
  server = await createServer({ configFile: false, plugins: [routerBridge, react()], ssr: { noExternal: ["react-router-dom"] }, server: { middlewareMode: true, hmr: false, ws: false }, appType: "custom" });
  TeamLineups = (await server.ssrLoadModule("/app/javascript/apa/LineupsScreen.tsx")).TeamLineups;
});
after(async () => { await server?.close(); });

function render(skills: (number | null)[], match: React.ComponentProps<typeof TeamLineups>["match"] = undefined, identified = true) {
  const team = { external_id: "12", name: "Test team", players: skills.map((skill_level, i) => ({ name: "Player " + (i + 1), skill_level, ...(identified ? { external_id: String(i + 1) } : {}) })) };
  return renderToStaticMarkup(createElement(MemoryRouter, null, createElement(TeamLineups, { team, match, teams: [team], normalizedHistory: {} })));
}

test("unrated players are available by default and count as provisional SL3", () => {
  const html = render([null, 3, 4, 6, 7]);
  assert.match(html, /5 eligible · 1 legal lineups · No lineup selected/);
  assert.match(html, /Provisional SL3/);
  assert.match(html, /23\/23/);
  assert.equal((html.match(/<input[^>]*checked=""[^>]*\/>/g) || []).length, 5);
  assert.match(html, /Ranked by skill total/);
  assert.doesNotMatch(html, /Recommended lineup/);
});

test("illegal skill totals and insufficient rosters display no legal lineup", () => {
  for (const skills of [[7, 7, 4, 4, 3], [2, 3, 4, 5]]) {
    const html = render(skills);
    assert.match(html, /0 legal lineups/);
    assert.match(html, /No legal five-player lineup fits these selections/);
  }
});

test("empty and oversized rosters have explicit guard messages", () => {
  assert.match(render([]), /no synchronized roster/);
  assert.match(render(Array(9).fill(3)), /exceeds the supported eight-player roster size/);
});

test("saved match plans require verified player identifiers", () => {
  const match = { external_id: "99" };
  assert.match(render([3, 3, 3, 4, 6], match, false), /obtain player identifiers before saving match plans/);
  assert.match(render([3, 3, 3, 4, 6], match), /Loading match plan/);
});
