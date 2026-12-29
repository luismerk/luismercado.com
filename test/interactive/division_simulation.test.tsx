import { expect, test } from "vitest";
import { divisionFixtures, simulateDivision } from "../../app/javascript/apa/divisionSimulation";
import type { DivisionEvidence } from "../../app/javascript/types/apa";

test("prepares unique future fixtures and preserves home-away score orientation", () => {
  const home = { external_id: "a", name: "A", schedule_imported: true };
  const away = { external_id: "b", name: "B", schedule_imported: true };
  const other = { external_id: "c", name: "C", schedule_imported: true };
  const match = { external_id: "1", home, away, starts_at: "2099-01-01" };
  const evidence: DivisionEvidence = {
    division_external_id: "1",
    membership_complete: true,
    expected_team_count: 3,
    teams: [home, away, other],
    matches: [
      match,
      match,
      { ...match, external_id: "2", scores: { home: 9, away: 5 } },
      { ...match, external_id: "3", starts_at: "2000-01-01" },
      { ...match, external_id: "4" },
      { ...match, external_id: "5", away: other },
    ],
  };
  const probabilities = Array<number>(256).fill(0);
  probabilities[9 * 16 + 5] = 1;
  const result = divisionFixtures(evidence, "b", new Map([["1", probabilities]]));
  expect(result.missing).toBe(2);
  expect(result.neutralCount).toBe(1);
  expect(result.fixtures).toHaveLength(2);
  expect(result.fixtures[0].probabilities[5 * 16 + 9]).toBe(1);
  const standings = simulateDivision(
    evidence.teams.map((team) => ({ ...team, points: 0 })),
    result.fixtures,
    100,
  );
  expect(standings[1].expectedPoints).toBeCloseTo(9);
  expect(() => simulateDivision([], result.fixtures)).toThrow("Invalid division fixture");
  expect(() =>
    simulateDivision(
      evidence.teams.map((team) => ({ ...team, points: 0 })),
      [{ home: "a", away: "b", probabilities: [] }],
    ),
  ).toThrow("Invalid score distribution");
});
