import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { simulateDivision } from "../../app/javascript/apa/divisionSimulation.ts";

describe("division simulation", () => {
  const teams = [
    { external_id: "a", points: 5 },
    { external_id: "b", points: 4 },
  ];
  it("credits both teams from the same sampled score", () => {
    const probabilities = Array<number>(256).fill(0);
    probabilities[9 * 16 + 6] = 1;
    const result = simulateDivision(teams, [{ home: "a", away: "b", probabilities }], 100);
    assert.ok(Math.abs(result[0].expectedPoints - 14) < 1e-9);
    assert.ok(Math.abs(result[1].expectedPoints - 10) < 1e-9);
    assert.ok(Math.abs(result[0].positions[0] - 1) < 1e-9);
  });
  it("splits tied positions without alphabetical bias", () => {
    const tied = teams.map((team) => ({ ...team, points: 0 }));
    const result = simulateDivision(tied, [], 2000);
    assert.ok(Math.abs(result[0].positions[0] - 0.5) < 0.05);
    assert.ok(Math.abs(result[1].positions[0] - 0.5) < 0.05);
  });
});
