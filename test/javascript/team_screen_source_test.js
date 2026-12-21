import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const screen = readFileSync(new URL("../../app/javascript/apa/TeamScreen.jsx", import.meta.url), "utf8");
const app = readFileSync(new URL("../../app/javascript/apa/App.jsx", import.meta.url), "utf8");

test("team page reads synchronized data, not live APA or legacy teams", () => {
  assert.match(screen, /fetch\("\/api\/league-snapshot"/);
  assert.doesNotMatch(screen, /ConnectedTeams|TemporaryConnection|\/api\/teams\b/);
  assert.doesNotMatch(app, /AuthorizationModal|createTemporaryCredential/);
});

test("sync requires explicitly supplied token and renders the previous snapshot independently", () => {
  assert.match(screen, /onSubmit=\{sync\}/);
  assert.match(screen, /method: "POST"/);
  assert.match(screen, /temporary_token: value/);
  assert.match(screen, /Last successful sync/);
  assert.match(screen, /tokenField\.current\.value = ""/);
});
