import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, test } from "vitest";
import { LineupStability, compareFixedPairings } from "../../app/javascript/apa/LineupStability";
import { neutral } from "../../app/javascript/apa/lineupProjection";

type Candidates = Parameters<typeof compareFixedPairings>[0];
type Predictions = Parameters<typeof compareFixedPairings>[1];

const candidates = [1, 2].map((id) => ({
  player_ids: [id],
  projection: { optimalPairing: { opponentIds: [21] } },
})) as Candidates;
const predictions: Predictions = new Map();
const playerById = new Map();

test("fixed pairing stability is opt-in and reports all seven assumptions and tied leaders", async () => {
  render(<LineupStability candidates={candidates} predictions={predictions} playerById={playerById} />);
  const details = screen.getByText(/Lineup stability/).closest("details")!;
  expect(within(details).queryByText("Current")).not.toBeInTheDocument();
  details.open = true;
  fireEvent(details, new Event("toggle"));
  expect(await within(details).findByText("Current")).toBeVisible();
  expect(within(details).getAllByText("Recommended lineup leads or ties")).toHaveLength(7);
  expect(within(details).getAllByText("50.0%")).toHaveLength(14);
  expect(within(details).getAllByText("+0.0 pp")).toHaveLength(7);
  expect(details.querySelectorAll(".apa-stability-card[data-current=true]")).toHaveLength(1);
  expect(within(details).getAllByText("#2: 2")).toHaveLength(7);
});

test("incomplete comparisons do not claim a winner", async () => {
  const missing: Predictions = new Map([[1, new Map([[21, { scoreDistribution: { outcomes: neutral } }]])]]);
  render(<LineupStability candidates={candidates} predictions={missing} playerById={playerById} />);
  const details = screen.getByText(/Lineup stability/).closest("details")!;
  details.open = true;
  fireEvent(details, new Event("toggle"));
  expect(await within(details).findByText("Current")).toBeVisible();
  expect(within(details).getAllByText("Comparison unavailable")).toHaveLength(7);
});

test("a single candidate has no stability comparison", () => {
  render(<LineupStability candidates={candidates.slice(0, 1)} predictions={predictions} playerById={playerById} />);
  expect(screen.queryByText(/Lineup stability/)).not.toBeInTheDocument();
});
