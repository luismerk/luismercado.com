import test from "node:test";
import assert from "node:assert/strict";
import { createTemporaryCredential } from "../../app/javascript/apa/temporaryCredential.js";

const reply = (status, body) => ({ status, ok: status >= 200 && status < 300, json: async () => body });

test("only explicit requests reuse a tab's credential for team and roster lookups", async () => {
  const credential = createTemporaryCredential();
  const requests = [];
  const fetcher = async (path, options) => {
    requests.push({ path, body: JSON.parse(options.body) });
    assert.equal(options.cache, "no-store");
    assert.equal(options.headers["X-CSRF-Token"], "synthetic-csrf");
    return reply(200, {});
  };
  assert.equal(credential.has(), false);
  credential.set("synthetic-token");
  assert.equal(requests.length, 0);
  assert.equal(createTemporaryCredential().has(), false);
  await credential.request({ csrf: "synthetic-csrf", fetcher });
  await credential.request({ teamId: "12", csrf: "synthetic-csrf", fetcher });
  assert.deepEqual(requests, [
    { path: "/api/temporary-connection", body: { confirmed: true, temporary_token: "synthetic-token" } },
    { path: "/api/temporary-connection/roster", body: { confirmed: true, temporary_token: "synthetic-token", roster: { team_id: "12" } } }
  ]);
  credential.clear();
  await assert.rejects(credential.request({ fetcher }), /Enter an APA authorization token/);
  assert.equal(requests.length, 2);
});

test("expiry, rejection, invalid credentials and a lost dashboard session clear the token", async () => {
  for (const [status, code] of [[422, "credential_expired"], [422, "credential_rejected"], [422, "credential_invalid"], [401, undefined]]) {
    const credential = createTemporaryCredential();
    credential.set("synthetic-token");
    await assert.rejects(credential.request({ fetcher: async () => reply(status, { error: "Rejected", code }) }));
    assert.equal(credential.has(), false);
  }
});

test("transient failures, rate limits and unrelated validation errors retain the token", async () => {
  const credential = createTemporaryCredential();
  credential.set("synthetic-token");
  for (const status of [429, 502, 403, 422]) {
    await assert.rejects(credential.request({ fetcher: async () => reply(status, { error: "Try again" }) }));
    assert.equal(credential.has(), true);
  }
  await assert.rejects(credential.request({ fetcher: async () => { throw new Error("Network failure"); } }));
  assert.equal(credential.has(), true);
  await assert.rejects(credential.request({ fetcher: async () => ({ status: 429, ok: false, json: async () => { throw new Error("Not JSON"); } }) }));
  assert.equal(credential.has(), true);
});

test("a stale rejection cannot clear a replacement token", async () => {
  const credential = createTemporaryCredential();
  credential.set("synthetic-first");
  let finish;
  const pending = credential.request({ fetcher: () => new Promise(resolve => { finish = resolve; }) });
  credential.set("synthetic-second");
  finish(reply(422, { code: "credential_expired" }));
  await assert.rejects(pending);
  assert.equal(credential.has(), true);
  await credential.request({ fetcher: async (_path, options) => {
    assert.equal(JSON.parse(options.body).temporary_token, "synthetic-second");
    return reply(200, {});
  } });
});
