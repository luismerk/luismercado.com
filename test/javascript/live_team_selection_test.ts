import test from "node:test";
import assert from "node:assert/strict";
import { selectLiveTeam, lastLiveTeam, rememberLiveTeam, liveTeamLabel } from "../../app/javascript/apa/liveTeamSelection.ts";

test("restore a selected team only when it is in the current live list", () => {
  const teams = [{ name: "A", external_id: "12" }, { name: "B", external_id: "34" }];
  assert.equal(selectLiveTeam(teams, "34"), "34");
  assert.equal(selectLiveTeam(teams, "999"), "12");
  assert.equal(selectLiveTeam([], "34"), "");
});

test("persist only the last viewed team selection, and clear on signout", () => {
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); }, removeItem: (key: string) => { values.delete(key); }
  };
  rememberLiveTeam("34", storage);
  assert.equal(lastLiveTeam(storage), "34");
  assert.deepEqual([...values.values()], ["34"]);
  rememberLiveTeam("", storage);
  assert.equal(lastLiveTeam(storage), "");
});

test("blocked browser storage does not break team selection", () => {
  const storage = { getItem: () => { throw Error("Unavailable"); }, setItem: () => { throw Error("Unavailable"); }, removeItem: () => { throw Error("Unavailable"); } };
  assert.equal(lastLiveTeam(storage), "");
  assert.doesNotThrow(() => rememberLiveTeam("34", storage));
});

test("same-name teams have distinguishable labels based on their real APA IDs", () => {
  const teams = [{ name: "Example Team", external_id: "12" }, { name: "Example Team", external_id: "34" }];
  assert.deepEqual(teams.map(liveTeamLabel), ["Example Team · APA ID 12", "Example Team · APA ID 34"]);
  assert.equal(selectLiveTeam(teams, "34"), "34");
});
