import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// The Team screen delegates upstream requests to ConnectedTeams. Keep the
// legacy database roster out of this view, even when APA is disconnected.
const screen = readFileSync(new URL("../../app/javascript/apa/TeamScreen.jsx", import.meta.url), "utf8");

test("Team screen delegates to the live APA view and never fetches legacy teams", () => {
  assert.match(screen, /\{live && <ConnectedTeams/);
  assert.doesNotMatch(screen, /\/api\/teams\b|fetch\s*\(/);
  assert.doesNotMatch(screen, /Previously saved teams|Legacy saved team|team\.players/);
});

test("disconnected Team screen keeps connection controls and an unavailable state", () => {
  assert.match(screen, /temporaryConnection && !modalOpen && <TemporaryConnection/);
  assert.match(screen, /!live && !temporaryConnection/);
  assert.match(screen, /APA connection is unavailable/);
});
