import { describe, expect, it } from "vitest";
import { simulateDivision } from "../../app/javascript/apa/divisionSimulation";

describe("division simulation", () => {
  const teams = [
    { external_id: "a", points: 5 },
    { external_id: "b", points: 4 },
  ];
  it("credits both teams from the same sampled score", () => {
    const probabilities = Array<number>(256).fill(0);
    probabilities[9 * 16 + 6] = 1;
    const result = simulateDivision(teams, [{ home: "a", away: "b", probabilities }], 100);
    expect(result[0].expectedPoints).toBeCloseTo(14);
    expect(result[1].expectedPoints).toBeCloseTo(10);
    expect(result[0].positions[0]).toBeCloseTo(1);
  });
  it("splits tied positions without alphabetical bias", () => {
    const tied = teams.map((team) => ({ ...team, points: 0 }));
    const result = simulateDivision(tied, [], 2000);
    expect(result[0].positions[0]).toBeCloseTo(0.5, 1);
    expect(result[1].positions[0]).toBeCloseTo(0.5, 1);
  });
});
