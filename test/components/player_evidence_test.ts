import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";
import react from "@vitejs/plugin-react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

let server: Awaited<ReturnType<typeof createServer>>;
let Panel: typeof import("../../app/javascript/apa/PlayerEvidencePanel.tsx").default;
before(async () => {
  server = await createServer({ configFile: false, plugins: [react()], server: { middlewareMode: true, hmr: false, ws: false }, appType: "custom" });
  Panel = (await server.ssrLoadModule("/app/javascript/apa/PlayerEvidencePanel.tsx")).default;
});
after(async () => { await server?.close(); });

function render(props: React.ComponentProps<typeof Panel>) {
  return renderToStaticMarkup(createElement(Panel, props));
}

test("empty evidence renders safe totals and disabled pagination", () => {
  const html = render({ history: {}, roster: [], storedPlayers: [] });
  assert.match(html, /0 identified players · 0 with results · 0 match appearances/);
  assert.match(html, /Roster players with no eligible results: None/);
  assert.match(html, /Page 1 of 1/);
  assert.match(html, /<button[^>]*disabled=""[^>]*>Previous<\/button>/);
  assert.match(html, /<button[^>]*disabled=""[^>]*>Next<\/button>/);
});

test("roster scope displays linked players and distinguishes unknown skill and missing evidence", () => {
  const roster = [{ external_id: "team", name: "Example Team", players: [
    { alias_external_id: "1", name: "Linked Player", skill_level: 3 },
    { alias_external_id: "2", name: "New Player", skill_level: null },
    { name: "Unlinked Player", skill_level: 4 }
  ] }];
  const history = { match: { scores: [{ external_id: "score", alias_external_id: "1", player_name: "Linked Player", match_external_id: "10", match_position: 1, skill_level: 3, opponent_skill_level: 4, starts_at: "2026-01-01" }] } };
  const html = render({ history, roster, storedPlayers: [{ alias_external_id: "3", name: "Historical Only" }] });
  assert.match(html, /3 identified players · 1 with results · 1 match appearances/);
  assert.match(html, /Unlinked roster entries: 1/);
  assert.match(html, /Roster players with no eligible results: New Player/);
  assert.match(html, /Example Team: 3 \/ 1/);
  assert.match(html, /Example Team: Unknown \/ —/);
  assert.doesNotMatch(html, /Historical Only|Unlinked Player/);
});
