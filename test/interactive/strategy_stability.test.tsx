import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { StrategyStability } from "../../app/javascript/apa/StrategyStability";
import { reweightMatrix, rerankScenario } from "../../app/javascript/apa/strategySensitivity";
import { neutral, projectLineups, rankOptimalLineups } from "../../app/javascript/apa/lineupProjection";
import type { PredictionMatrix, ProjectedLineup } from "../../app/javascript/apa/lineupProjection";
import type { Lineup } from "../../app/javascript/apa/lineupCombinations";

const lineups: Lineup[] = [
  { player_ids: [1, 2, 3, 4, 5], total_skill: 15, seniors: 0, remaining_skill: 8 },
  { player_ids: [1, 2, 3, 4, 6], total_skill: 15, seniors: 0, remaining_skill: 8 },
];
const opponentLineups = [{ player_ids: [11, 12, 13, 14, 15] }];
const prediction = {
  scoreDistribution: {
    outcomes: neutral.map((o, i) => ({ ...o, probability: i === 0 ? 0.5 : 0.1 })),
    priorWeight: 6,
    evidenceWeight: 6,
    sampleSize: 6,
    ownSampleSize: 6,
    sameLevelSampleSize: 6,
  },
  contributingMatches: [
    { points: 3, opponent_points: 0, won: true, weight: 6, recency: 0.5, evidencePerspective: "own" as const },
  ],
};
const predictions: PredictionMatrix = new Map(
  [1, 2, 3, 4, 5, 6].map((id) => [
    id,
    new Map(opponentLineups[0].player_ids.map((opponent) => [opponent, id === 6 ? null : prediction])),
  ]),
);
const inputs = { lineups, opponentLineups, predictions, strategy: "win", weighting: undefined, allowConditional: false };
const baseline = { mode: "prior", factor: 1 } as const;

test.each(["points", "margin", "win", "loss", "safe", "upside"])("baseline matches the %s optimizer", (strategy) => {
  const expected = rankOptimalLineups(
    projectLineups(lineups, opponentLineups, predictions, strategy).filter(
      (lineup): lineup is ProjectedLineup<Lineup> => "projection" in lineup,
    ),
    strategy,
  ).filter((lineup) => lineup.projection.optimalPairing!.ownCoverage > 0);
  expect(expected.length).toBeGreaterThan(0);
  expect(rerankScenario({ ...inputs, strategy, assumption: baseline })).toEqual(expected);
});

test("reweighting changes probabilities without mutating original evidence", () => {
  expect(reweightMatrix(predictions, baseline)).toBe(predictions);
  for (const mode of ["prior", "recency", "opponent"] as const) {
    const matrix = reweightMatrix(predictions, { mode, factor: 0.5 });
    expect(matrix).not.toBeNull();
    expect(matrix?.get(6)?.get(11)).toBeNull();
    const outcomes = matrix?.get(1)?.get(11)?.scoreDistribution?.outcomes;
    expect(outcomes?.reduce((sum, o) => sum + o.probability, 0)).toBeCloseTo(1);
    expect(rerankScenario({ ...inputs, assumption: { mode, factor: 0.5 } })?.length).toBeGreaterThan(0);
  }
  expect(predictions.get(1)?.get(11)?.scoreDistribution?.outcomes[0].probability).toBe(0.5);
});

test("missing weights reject a changed assumption and no opponents produce no rankings", () => {
  const missing: PredictionMatrix = new Map([[1, new Map([[11, { scoreDistribution: { outcomes: neutral } }]])]]);
  expect(rerankScenario({ ...inputs, predictions: missing, assumption: { mode: "prior", factor: 2 } })).toBeNull();
  expect(rerankScenario({ ...inputs, opponentLineups: [], assumption: baseline })).toEqual([]);
});

test("the planner reranks only on request and clears results when assumptions change", () => {
  render(<StrategyStability inputs={inputs} playerById={new Map()} />);
  const details = screen.getByText("Strategy-aware lineup reranking").closest("details")!;
  details.open = true;
  expect(screen.queryByText(/Leading lineup/)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Recalculate lineup rankings" }));
  expect(screen.getByText("Current · Leading lineup")).toBeVisible();
  fireEvent.change(screen.getByLabelText("Modeling assumption"), { target: { value: "1" } });
  expect(screen.queryByText(/Leading lineup/)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Recalculate lineup rankings" }));
  expect(screen.getByText("Half prior · Leading lineup")).toBeVisible();
});

test("large workloads are blocked and empty results are explained", () => {
  const { rerender } = render(
    <StrategyStability inputs={{ ...inputs, lineups: Array(501).fill(lineups[0]) }} playerById={new Map()} />,
  );
  const details = screen.getByText("Strategy-aware lineup reranking").closest("details")!;
  details.open = true;
  expect(screen.getByRole("button", { name: "Recalculate lineup rankings" })).toBeDisabled();
  rerender(<StrategyStability inputs={{ ...inputs, opponentLineups: [] }} playerById={new Map()} />);
  fireEvent.click(screen.getByRole("button", { name: "Recalculate lineup rankings" }));
  expect(screen.getByRole("status")).toHaveTextContent("No supported ranking available.");
});
