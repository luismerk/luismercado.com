import { test } from "node:test";
import assert from "node:assert/strict";
import { raceFormat, comparisonPeriods } from "../../app/javascript/apa/practicePeriods.ts";
test("race formats distinguish open, even and handicapped races", () => {
  assert.equal(raceFormat({player_race_to:null}), "open");
  assert.equal(raceFormat({player_race_to:5,opponent_race_to:5}), "even");
  assert.equal(raceFormat({player_race_to:3,opponent_race_to:5}), "handicap");
});
test("comparison periods are inclusive, adjacent and equal length", () => {
  assert.deepEqual(comparisonPeriods("2026-03-01","2026-03-03","2026-12-22"), {current:{from:"2026-03-01",to:"2026-03-03"},previous:{from:"2026-02-26",to:"2026-02-28"}});
  const defaultPeriod = comparisonPeriods("","","2026-03-01");
  assert.ok(defaultPeriod);
  assert.equal(defaultPeriod.current.from,"2026-01-31");
  assert.equal(comparisonPeriods("2026-03-02","2026-03-01","2026-03-01"),null);
});
