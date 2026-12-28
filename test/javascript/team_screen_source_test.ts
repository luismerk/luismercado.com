import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const screen = readFileSync(new URL("../../app/javascript/apa/TeamScreen.tsx", import.meta.url), "utf8");
const management = readFileSync(new URL("../../app/javascript/apa/DataManagementScreen.tsx", import.meta.url), "utf8");
const panels = readFileSync(new URL("../../app/javascript/apa/SyncPanels.tsx", import.meta.url), "utf8");
const sync = readFileSync(new URL("../../app/javascript/apa/dataSync.ts", import.meta.url), "utf8");
const app = readFileSync(new URL("../../app/javascript/apa/App.tsx", import.meta.url), "utf8");

test("team page reads synchronized data, not live APA or legacy teams", () => {
  assert.match(screen, /fetch\("\/api\/league-snapshot"/);
  assert.doesNotMatch(screen, /ConnectedTeams|TemporaryConnection|\/api\/teams\b/);
  assert.doesNotMatch(app, /AuthorizationModal|createTemporaryCredential/);
});

test("sync requires explicitly supplied token and renders the previous snapshot independently", () => {
  assert.match(panels, /onSubmit=\{sync\}/);
  assert.match(sync, /method: "POST"/);
  assert.match(sync, /temporary_token: value/);
  assert.match(panels, /Last successful sync/);
  assert.match(management, /tokenField\.current\.value = ""/);
});

test("member roster has no administrative controls", () => {
  assert.doesNotMatch(screen, /temporary_token|DataCoverage|Sync APA data|HistoryIntegrityPanel/);
  assert.match(management, /diagnostics && <HistoryIntegrityPanel/);
});
