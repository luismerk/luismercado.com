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

test("three senior players cannot form a legal five-player lineup even below the cap", () => {
  const html = render([6, 6, 6, 2, 2]);
  assert.match(html, /5 eligible · 0 legal lineups/);
  assert.match(html, /No legal five-player lineup/);
});

test("six eligible players produce six combinations and initially show five", () => {
  const html = render([3, 3, 3, 3, 3, 3]);
  assert.match(html, /6 eligible · 6 legal lineups/);
  assert.match(html, /Show all 6 lineups/);
  assert.equal((html.match(/<tr data-chosen="false">/g) || []).length, 5);
});

test("eight low-skill players produce all 56 combinations", () => {
  const html = render(Array(8).fill(2));
  assert.match(html, /8 eligible · 56 legal lineups/);
  assert.match(html, /Show all 56 lineups/);
});

test("availability and required controls start independently", () => {
  const html = render([2, 3, 4, 5, 6]);
  assert.equal((html.match(/data-unavailable="false" data-required="false"/g) || []).length, 5);
  assert.equal((html.match(/type="checkbox"/g) || []).length, 10);
  assert.match(html, /Reset availability/);
});

test("unscheduled planning omits save and live-match controls", () => {
  const html = render([2, 3, 4, 5, 6]);
  assert.match(html, /1\. Preparation/);
  assert.match(html, /2\. Matchup strategy/);
  assert.doesNotMatch(html, /3\. Live match|Save current plan|Save plan|Most likely final/);
});

test("two seniors and exactly 23 skill are legal", () => {
  const html = render([7, 6, 4, 3, 3]);
  assert.match(html, /5 eligible · 1 legal lineups/);
  assert.match(html, /<td>23\/23<\/td><td>2<\/td>/);
});
