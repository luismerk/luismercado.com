import type { DivisionEvidence } from "../types/apa.ts";
import { convolveScores, neutral } from "./lineupProjection.ts";

export type DivisionFixture = {
  home: string;
  away: string;
  probabilities: readonly number[];
};

export type DivisionSeed = { external_id: string; points: number };

export function simulateDivision(
  teams: readonly DivisionSeed[],
  fixtures: readonly DivisionFixture[],
  trials = 2000,
  seed = 42,
) {
  const results = teams.map((team) => ({
    external_id: team.external_id,
    expectedPoints: 0,
    positions: Array<number>(teams.length).fill(0),
  }));
  const indexes = new Map(teams.map((team, index) => [team.external_id, index]));
  const prepared = fixtures.map((fixture) => {
    const home = indexes.get(fixture.home);
    const away = indexes.get(fixture.away);
    if (home === undefined || away === undefined || home === away) {
      throw new Error("Invalid division fixture");
    }
    let total = 0;
    const cumulative = fixture.probabilities.map((probability) => (total += probability));
    if (cumulative.length !== 256 || Math.abs(total - 1) > 1e-6) {
      throw new Error("Invalid score distribution");
    }
    return { home, away, cumulative };
  });
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  for (let trial = 0; trial < trials; trial++) {
    const points = teams.map((team) => team.points);
    for (const fixture of prepared) {
      const draw = random();
      const score = fixture.cumulative.findIndex((probability) => probability > draw);
      if (score < 0) {
        throw new Error("Score distribution did not cover draw");
      }
      points[fixture.home] += score >> 4;
      points[fixture.away] += score & 15;
    }
    const ranked = points.map((value, index) => ({ value, index, tie: random() }));
    ranked.sort((a, b) => b.value - a.value || a.tie - b.tie);
    ranked.forEach(({ index, value }, position) => {
      results[index].expectedPoints += value / trials;
      results[index].positions[position] += 1 / trials;
    });
  }
  return results;
}

export function divisionFixtures(
  evidence: DivisionEvidence,
  selectedId: string,
  forecasts: ReadonlyMap<string, readonly number[]>,
  now = Date.now(),
) {
  const fixtures: DivisionFixture[] = [];
  const seen = new Set<string>();
  const baseline = Array.from(convolveScores(Array.from({ length: 5 }, () => neutral)));
  let missing = 0;
  let neutralCount = 0;
  for (const match of evidence.matches) {
    if (seen.has(match.external_id)) {
      continue;
    }
    seen.add(match.external_id);
    if (match.scores?.home != null && match.scores.away != null) {
      continue;
    }
    const home = match.home?.external_id;
    const away = match.away?.external_id;
    if (!home || !away || !(Date.parse(match.starts_at ?? "") > now)) {
      missing++;
      continue;
    }
    const ownMatch = home === selectedId || away === selectedId;
    const forecast = forecasts.get(match.external_id);
    if (ownMatch && !forecast) {
      missing++;
      continue;
    }
    const probabilities = forecast ?? baseline;
    neutralCount += Number(!forecast);
    fixtures.push({
      home,
      away,
      probabilities:
        away === selectedId ? probabilities.map((_, i) => probabilities[(i & 15) * 16 + (i >> 4)]) : probabilities,
    });
  }
  return { fixtures, missing, neutralCount };
}
