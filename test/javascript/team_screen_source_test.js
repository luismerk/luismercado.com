import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const screen = readFileSync(new URL("../../app/javascript/apa/TeamScreen.jsx", import.meta.url), "utf8");
const management = readFileSync(new URL("../../app/javascript/apa/DataManagementScreen.jsx", import.meta.url), "utf8");
const app = readFileSync(new URL("../../app/javascript/apa/App.jsx", import.meta.url), "utf8");

test("team page reads synchronized data, not live APA or legacy teams", () => {
  assert.match(screen, /fetch\("\/api\/league-snapshot"/);
  assert.doesNotMatch(screen, /ConnectedTeams|TemporaryConnection|\/api\/teams\b/);
  assert.doesNotMatch(app, /AuthorizationModal|createTemporaryCredential/);
});

test("sync requires explicitly supplied token and renders the previous snapshot independently", () => {
  assert.match(management, /onSubmit=\{sync\}/);
  assert.match(management, /method: "POST"/);
  assert.match(management, /temporary_token: value/);
  assert.match(management, /Last successful sync/);
  assert.match(management, /tokenField\.current\.value = ""/);
});

test("member roster has no administrative controls", () => {
  assert.doesNotMatch(screen, /temporary_token|DataCoverage|Sync APA data|HistoryIntegrityPanel/);
  assert.match(management, /diagnostics && <HistoryIntegrityPanel/);
});
