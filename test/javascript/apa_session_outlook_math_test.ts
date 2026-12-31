import { test } from "node:test";
import assert from "node:assert/strict";
import { convolvePoints, modalPoints, mostLikelyRecords } from "../../app/javascript/apa/sessionOutlookMath.ts";

test("most likely session record is integer and all outcomes sum to matches played", () => {
  const actual = { winProbability: 1, lossProbability: 0, tieProbability: 0 };
  const projected = { winProbability: 0.51, lossProbability: 0.4, tieProbability: 0.09 };
  const records = mostLikelyRecords([actual, projected, projected, projected]);
  assert.ok(records.length);
  for (const r of records) {
    assert.equal(r.wins + r.losses + r.ties, 4);
    assert.ok([r.wins, r.losses, r.ties].every(Number.isInteger));
    assert.ok(r.wins >= 1);
  }
});

test("equally likely records preserve distinct integer alternatives", () => {
  const records = mostLikelyRecords([{ winProbability: 0.5, lossProbability: 0.5, tieProbability: 0 }]);
  assert.deepEqual(
    records.map(({ wins, losses, ties }) => [wins, losses, ties]),
    [
      [1, 0, 0],
      [0, 1, 0],
    ],
  );
});

test("session points use a possible integer total, not independently rounded expectations", () => {
  const distribution = convolvePoints([0.4, 0, 0.6], [0.4, 0, 0.6]);
  assert.equal(modalPoints(distribution), 2);
  assert.equal(modalPoints([1]), 0);
});
