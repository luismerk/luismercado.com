import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";
import react from "@vitejs/plugin-react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

let server: Awaited<ReturnType<typeof createServer>>;
let Strategy: typeof import("../../app/javascript/apa/LiveMatchStrategy.tsx").default;
before(async () => {
  server = await createServer({ configFile: false, plugins: [react()], server: { middlewareMode: true, hmr: false, ws: false }, appType: "custom" });
  Strategy = (await server.ssrLoadModule("/app/javascript/apa/LiveMatchStrategy.tsx")).default;
});
after(async () => { await server?.close(); });

const roster = (prefix: string) => [3, 3, 4, 5, 6].map((skill_level, i) => ({ id: prefix + i, name: prefix + " Player " + i, skill_level }));
function render(overrides: Partial<React.ComponentProps<typeof Strategy>> = {}) {
  return renderToStaticMarkup(createElement(Strategy, { players: roster("Our"), opponents: roster("Opponent"), unavailable: [], required: [], predictions: new Map(), ...overrides }));
}

test("initial live strategy shows neutral projections and temporary scoring disclaimer", () => {
  const html = render();
  assert.match(html, /0 – 0/);
  assert.match(html, /0\/23/);
  assert.match(html, /0\/5/);
  assert.match(html, /No favorable projected pairing/);
  assert.match(html, /0\/120/);
  assert.match(html, /not official APA scores or saved plans/);
  assert.match(html, /Scenario counts are not win probabilities/);
});

test("opponent selection defaults to opponent put-up without recording controls", () => {
  const html = render();
  assert.match(html, /<option value="opponent" selected="">Opponent<\/option>/);
  assert.match(html, /Choose opponent/);
  for (let i = 0; i < 5; i++) assert.match(html, new RegExp("Opponent Player " + i + " · SL"));
  assert.doesNotMatch(html, /Record completed match|Undo last result|Recommended first put-up|Legal responses/);
});

test("impossible own or opponent lineups display explicit constraint warning", () => {
  for (const overrides of [{ unavailable: ["Our0"] }, { opponents: roster("Opponent").slice(0, 4) }, { required: ["missing"] }]) {
    const html = render(overrides);
    assert.match(html, /No legal full matchup remains under current roster constraints/);
    assert.doesNotMatch(html, /Best-case projection|NaN|Infinity/);
  }
});
