import test from "node:test";
import assert from "node:assert/strict";
import { createTemporaryCredential } from "../../app/javascript/apa/temporaryCredential.ts";

const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), {status});

test("only explicit requests reuse a remembered credential for team and roster lookups", async () => {
  const credential = createTemporaryCredential();
  const requests: {path: Parameters<typeof fetch>[0]; body: unknown}[] = [];
  const fetcher: typeof fetch = async (path, options) => {
    requests.push({ path, body: JSON.parse(String(options?.body)) });
    assert.equal(options?.cache, "no-store");
    assert.equal(new Headers(options?.headers).get("X-CSRF-Token"), "synthetic-csrf");
    return reply(200, { teams: [], remembered: true });
  };
  assert.equal(credential.has(), false);
  assert.equal(credential.getSnapshot().mode, "configured");
  credential.set("synthetic-token");
  assert.equal(credential.getSnapshot().mode, "temporary");
  assert.equal(requests.length, 0);
  assert.equal(createTemporaryCredential().has(), false);
  await credential.request({ csrf: "synthetic-csrf", fetcher });
  await credential.request({ teamId: "12", csrf: "synthetic-csrf", fetcher });
  assert.deepEqual(requests, [
    { path: "/api/temporary-connection", body: { confirmed: true, temporary_token: "synthetic-token" } },
    { path: "/api/temporary-connection/roster", body: { confirmed: true, roster: { team_id: "12" } } }
  ]);
  credential.clear();
  await assert.rejects(credential.request({ fetcher }), /Enter an APA authorization token/);
  assert.equal(requests.length, 2);
});

test("expiry, rejection, invalid credentials and a lost dashboard session clear the token", async () => {
  for (const [status, code] of [[422, "credential_expired"], [422, "credential_missing"], [422, "credential_rejected"], [422, "credential_invalid"], [401, undefined]] as const) {
    const credential = createTemporaryCredential();
    credential.set("synthetic-token");
    await assert.rejects(credential.request({ fetcher: async () => reply(status, { error: "Rejected", code }) }));
    assert.equal(credential.has(), false);
    assert.equal(credential.getSnapshot().mode, "replacement_required");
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
  await assert.rejects(credential.request({ fetcher: async () => new Response("Not JSON", {status: 429}) }));
  assert.equal(credential.has(), true);
});

test("a stale rejection cannot clear a replacement token", async () => {
  const credential = createTemporaryCredential();
  credential.set("synthetic-first");
  let finish!: (response: Response) => void;
  const pending = credential.request({ fetcher: () => new Promise<Response>(resolve => { finish = resolve; }) });
  credential.set("synthetic-second");
  finish(reply(422, { code: "credential_expired" }));
  await assert.rejects(pending);
  assert.equal(credential.has(), true);
  await credential.request({ fetcher: async (_path, options) => {
    assert.equal(JSON.parse(String(options?.body)).temporary_token, "synthetic-second");
    return reply(200, {});
  } });
});

test("selected source and team results survive view navigation, until expiry or explicit switch", async () => {
  const credential = createTemporaryCredential();
  const modes: string[] = [];
  const unsubscribe = credential.subscribe(() => modes.push(credential.getSnapshot().mode));
  credential.set("synthetic-token");
  const teams = [{ external_id: "12", name: "Synthetic Team", format: "EIGHT" }];
  await credential.request({ fetcher: async () => reply(200, { teams }) });
  assert.deepEqual(credential.getSnapshot(), { mode: "temporary", teams });
  await assert.rejects(credential.request({ fetcher: async () => reply(429, { error: "Wait" }) }));
  assert.deepEqual(credential.getSnapshot(), { mode: "temporary", teams });
  await assert.rejects(credential.request({ teamId: "12", fetcher: async () => reply(422, { code: "credential_expired" }) }));
  assert.deepEqual(credential.getSnapshot(), { mode: "replacement_required", teams: null });
  credential.set("synthetic-replacement");
  credential.clear();
  assert.deepEqual(credential.getSnapshot(), { mode: "configured", teams: null });
  unsubscribe();
  assert.deepEqual(modes, ["temporary", "temporary", "replacement_required", "temporary", "configured"]);
});

test("a new page restores the selected authorization without sending the raw value", async () => {
  const credential = createTemporaryCredential("temporary");
  assert.equal(credential.has(), true);
  await credential.request({ fetcher: async (_path, options) => {
    assert.deepEqual(JSON.parse(String(options?.body)), { confirmed: true });
    assert.equal(options?.credentials, "same-origin");
    return reply(200, { teams: [], remembered: true });
  } });
  await assert.rejects(credential.request({ fetcher: async () => reply(422, { code: "credential_missing" }) }));
  assert.equal(credential.getSnapshot().mode, "replacement_required");
});

test("disconnect clears the selected source only after server acknowledgement", async () => {
  const credential = createTemporaryCredential("temporary");
  await assert.rejects(credential.disconnect({ fetcher: async () => reply(502, {}) }));
  assert.equal(credential.has(), true);
  await credential.disconnect({ csrf: "synthetic-csrf", fetcher: async (path, options) => {
    assert.equal(path, "/api/temporary-connection/disconnect");
    assert.deepEqual(JSON.parse(String(options?.body)), {});
    assert.equal(new Headers(options?.headers).get("X-CSRF-Token"), "synthetic-csrf");
    return reply(200, { disconnected: true });
  } });
  assert.equal(credential.getSnapshot().mode, "configured");
});

test("opening Team after a full reload uses the remembered token and loads once", async () => {
  const credential = createTemporaryCredential("temporary");
  let requests = 0;
  const options = { csrf: "synthetic-csrf", fetcher: (async (path, request) => {
    requests++;
    assert.equal(path, "/api/temporary-connection");
    assert.deepEqual(JSON.parse(String(request?.body)), { confirmed: true });
    return reply(200, { teams: [{ external_id: "12" }], remembered: true });
  }) satisfies typeof fetch};
  await credential.restoreTeams(options);
  assert.deepEqual(credential.getSnapshot().teams, [{ external_id: "12" }]);
  assert.equal(credential.restoreTeams(options), null);
  assert.equal(createTemporaryCredential("configured").restoreTeams(options), null);
  assert.equal(createTemporaryCredential("replacement_required").restoreTeams(options), null);
  assert.equal(requests, 1);
});

test("initial test does not select the live view until teams arrive", async () => {
  const credential = createTemporaryCredential();
  let finish!: (response: Response) => void;
  const pending = credential.test({ value: "synthetic-token", fetcher: (_path, options) => {
    assert.deepEqual(JSON.parse(String(options?.body)), { confirmed: true, temporary_token: "synthetic-token" });
    return new Promise<Response>(resolve => { finish = resolve; });
  } });
  assert.equal(credential.has(), false);
  assert.equal(credential.restoreTeams({}), null);
  const teams = [{ external_id: "12", format: "EIGHT" }];
  finish(reply(200, { teams, remembered: true }));
  await pending;
  assert.equal(credential.has(), true);
  assert.equal(credential.isRemembered(), true);
  assert.deepEqual(credential.getSnapshot().teams, teams);
  await credential.request({ teamId: "12", fetcher: async (_path, options) => {
    assert.deepEqual(JSON.parse(String(options?.body)), { confirmed: true, roster: { team_id: "12" } });
    return reply(200, { roster: { players: [] } });
  } });
});

test("initial test failure does not select the live view", async () => {
  const credential = createTemporaryCredential();
  await assert.rejects(credential.test({ value: "synthetic-token", fetcher: async () => reply(422, { code: "credential_rejected" }) }));
  assert.equal(credential.getSnapshot().mode, "replacement_required");
  assert.equal(credential.has(), false);
});

test("replacement prompt is created only for a rejected remembered authorization", async () => {
  const credential = createTemporaryCredential("temporary");
  assert.equal(credential.replacementPrompt(), null);
  for (const status of [429, 502]) {
    await assert.rejects(credential.request({ fetcher: async () => reply(status, {}) }));
    assert.equal(credential.replacementPrompt(), null);
  }
  await assert.rejects(credential.request({ fetcher: async () => reply(422, { code: "credential_expired" }) }));
  const first = credential.replacementPrompt();
  assert.notEqual(first, null);
  await assert.rejects(credential.test({ value: "invalid-token", fetcher: async () => reply(422, { code: "credential_rejected" }) }));
  assert.equal(credential.replacementPrompt(), first);
  await credential.test({ value: "replacement", fetcher: async () => reply(200, { teams: [], remembered: true }) });
  assert.equal(credential.replacementPrompt(), null);
  await assert.rejects(credential.request({ teamId: "12", fetcher: async () => reply(422, { code: "credential_rejected" }) }));
  assert.notEqual(credential.replacementPrompt(), first);
  credential.clear();
  assert.equal(credential.replacementPrompt(), null);
});

test("replacement already required after reload prompts, but an expired dashboard login does not", async () => {
  assert.notEqual(createTemporaryCredential("replacement_required").replacementPrompt(), null);
  const credential = createTemporaryCredential("temporary");
  await assert.rejects(credential.request({ fetcher: async () => reply(401, {}) }));
  assert.equal(credential.replacementPrompt(), null);
});

test("bad initial token stays in inline form instead of opening a second modal", async () => {
  const credential = createTemporaryCredential();
  await assert.rejects(credential.test({ value: "invalid", fetcher: async () => reply(422, { code: "credential_invalid" }) }));
  assert.equal(credential.replacementPrompt(), null);
});
