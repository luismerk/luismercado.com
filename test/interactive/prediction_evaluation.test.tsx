import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test, vi } from "vitest";
import BacktestPanel from "../../app/javascript/apa/BacktestPanel.tsx";
import DatasetBacktestPanel from "../../app/javascript/apa/DatasetBacktestPanel.tsx";
import FreshHoldout from "../../app/javascript/apa/FreshHoldout.tsx";
import CalibrationChart from "../../app/javascript/apa/CalibrationChart.tsx";

const history = Object.fromEntries(Array.from({ length: 10 }, (_, i) => {
  const id = String(i + 1);
  const won = i % 2 === 0;
  return [id, { status: "complete", scores: [{ external_id: "history:" + id, match_external_id: id, match_position: 1, player_external_id: "11", alias_external_id: "101", opponent_alias_external_id: "202", skill_level: 3, opponent_skill_level: 4, starts_at: "2025-01-" + id.padStart(2, "0"), won, points: won ? 2 : 1, opponent_points: won ? 1 : 2 }] }];
}));
const coverage = { stored: 11, eligible: 10, excluded: 1, invalid_skill: 1 };
afterEach(() => localStorage.clear());
async function backtest(props = {}) {
  render(<BacktestPanel teams={[]} normalizedHistory={history} coverage={coverage} {...props} />);
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Run historical backtest" }));
  return user;
}
async function optimize() {
  render(<BacktestPanel teams={[]} normalizedHistory={history} coverage={coverage} />);
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Optimize model" }));
  return user;
}
const tableFor = (heading: string) => within(screen.getByRole("heading", { name: heading }).parentElement!).getByRole("table");
test("chronological backtest separates eight validation and two test matches", async () => {
  await backtest();
  expect(screen.getByRole("heading", { name: "Validation · 8 matches" })).toBeVisible();
  expect(screen.getByRole("heading", { name: "Held-out test · 2 matches" })).toBeVisible();
});
test("backtest counts unique matches rather than player perspectives", async () => {
  await backtest();
  expect(screen.getByText(/Evaluated unique matches: 10 · Eligible but not evaluated: 0/)).toBeVisible();
});
test.each(["Validation · 8 matches", "Held-out test · 2 matches"])("backtest renders neutral benchmark in %s", async heading => {
  await backtest();
  const row = within(tableFor(heading)).getByText("neutral").closest("tr")!;
  expect(within(row).getByRole("cell", { name: "0.250" })).toBeVisible();
  expect(within(row).getByRole("cell", { name: "0.693" })).toBeVisible();
});
test("dataset exclusions expose normalized exclusion reasons", async () => {
  const user = await backtest();
  await user.click(screen.getByText("Dataset exclusions"));
  expect(screen.getByText("invalid skill: 1")).toBeVisible();
});
test("invalid score is excluded from evaluated observations", async () => {
  const invalid = { ...history, bad: { scores: [{ ...history["1"].scores[0], external_id: "bad", match_external_id: "bad", points: 9 }] } };
  const user = await backtest({ normalizedHistory: invalid });
  await user.click(screen.getByText("Excluded observations"));
  const label = screen.getByText("Invalid score", { exact: true });
  expect(label.nextElementSibling).toHaveTextContent("1");
});
test("optimization ranks candidates and enables freezing", async () => {
  await optimize();
  expect(screen.getByRole("heading", { name: "Validation-ranked configurations" })).toBeVisible();
  expect(screen.getByRole("button", { name: "Freeze optimized candidate" })).toBeEnabled();
  expect(screen.getByText(/candidates evaluated · bounded coordinate search/)).toBeVisible();
});
test("optimization exposes score loss uncertainty", async () => {
  await optimize();
  expect(screen.getByRole("heading", { name: "Score loss uncertainty" })).toBeVisible();
});
test("optimized candidate is frozen with explicit configuration", async () => {
  const user = await optimize();
  await user.click(screen.getByRole("button", { name: "Freeze optimized candidate" }));
  const frozen = JSON.parse(localStorage.getItem("apa-prediction-frozen-candidate-v1")!);
  expect(frozen.model).toMatchObject({ name: "frozen candidate", twoSided: true, priorWeight: expect.any(Number) });
  expect(screen.getByRole("button", { name: "Evaluate new matches" })).toBeVisible();
});
test("matched comparison uses same chronological cohort", async () => {
  render(<DatasetBacktestPanel broad={history} focused={history} />);
  await userEvent.setup().click(screen.getByRole("button", { name: "Compare datasets" }));
  expect(screen.getByRole("heading", { name: "Validation · 8 shared matches" })).toBeVisible();
  expect(screen.getByRole("heading", { name: "Held-out test · 2 shared matches" })).toBeVisible();
});
test("identical datasets have zero score loss difference", async () => {
  render(<DatasetBacktestPanel broad={history} focused={history} />);
  await userEvent.setup().click(screen.getByRole("button", { name: "Compare datasets" }));
  expect(within(tableFor("Validation · 8 shared matches")).getAllByText("0.0000")).toHaveLength(3);
});
test("comparison rejects mismatched evaluation cohorts", async () => {
  const broad = { ...history }; delete broad["1"];
  render(<DatasetBacktestPanel broad={broad} focused={history} />);
  await userEvent.setup().click(screen.getByRole("button", { name: "Compare datasets" }));
  expect(screen.getByRole("alert")).toHaveTextContent("Evaluation cohorts do not match.");
});
test("comparison disabled when focused evidence is unavailable", () => {
  render(<DatasetBacktestPanel broad={history} />);
  expect(screen.getByRole("button", { name: "Compare datasets" })).toBeDisabled();
});
const candidate = { model: { priorWeight: 8, halfLifeDays: 365, skillDistanceDecay: null, opponentWeight: 1 } };
test("prospective evaluation excludes all matches before freeze", async () => {
  render(<FreshHoldout candidate={candidate as unknown as React.ComponentProps<typeof FreshHoldout>["candidate"]} teams={[]} normalizedHistory={history} />);
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Freeze optimized candidate" }));
  await user.click(screen.getByRole("button", { name: "Evaluate new matches" }));
  expect(screen.getByText("0 prospective individual matches.")).toBeVisible();
  expect(screen.getByText("Insufficient team matches for a confidence interval.")).toBeVisible();
});
test("prospective evaluation counts only matches after stored cutoff", async () => {
  localStorage.setItem("apa-prediction-frozen-candidate-v1", JSON.stringify({ cutoff: Date.parse("2025-01-08"), model: { ...candidate.model, name: "frozen candidate", twoSided: true } }));
  render(<FreshHoldout teams={[]} normalizedHistory={history} />);
  await userEvent.setup().click(screen.getByRole("button", { name: "Evaluate new matches" }));
  expect(screen.getByText("2 prospective individual matches.")).toBeVisible();
});
test("invalid stored candidate JSON falls back to unfrozen state", () => {
  localStorage.setItem("apa-prediction-frozen-candidate-v1", "{invalid");
  render(<FreshHoldout candidate={candidate as unknown as React.ComponentProps<typeof FreshHoldout>["candidate"]} teams={[]} normalizedHistory={history} />);
  expect(screen.getByRole("button", { name: "Freeze optimized candidate" })).toBeEnabled();
});
test("storage failure is reported without pretending candidate is frozen", async () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("Quota exceeded"); });
  render(<FreshHoldout candidate={candidate as unknown as React.ComponentProps<typeof FreshHoldout>["candidate"]} teams={[]} normalizedHistory={history} />);
  await userEvent.setup().click(screen.getByRole("button", { name: "Freeze optimized candidate" }));
  expect(screen.getByRole("alert")).toHaveTextContent("Unable to persist frozen candidate: Quota exceeded");
  expect(screen.getByRole("button", { name: "Freeze optimized candidate" })).toBeEnabled();
});
const model = (name: string, predicted: number, observed: number) => ({ model: { name }, validation: { calibration: [{ lower: 0.4, upper: 0.5, count: 4, predicted, observed }, { lower: 0.5, upper: 0.6, count: 0 }] }, test: { calibration: [] } }) as unknown as React.ComponentProps<typeof CalibrationChart>["models"][number];
test("calibration chart omits empty bins and labels empty test period", () => {
  render(<CalibrationChart models={[model("current", .45, .5)]} />);
  expect(screen.getByRole("img", { name: /validation observed/ }).querySelectorAll("circle")).toHaveLength(1);
  expect(screen.getByText("No evaluated matches.")).toBeVisible();
});
test("calibration model selector updates plotted coordinates", async () => {
  render(<CalibrationChart models={[model("current", .45, .5), model("candidate", .6, .75)]} />);
  const user = userEvent.setup();
  await user.selectOptions(screen.getByLabelText("Model"), "candidate");
  const circle = screen.getByRole("img", { name: /validation observed/ }).querySelector("circle");
  expect(circle).toHaveAttribute("cx", "225");
  expect(circle).toHaveAttribute("cy", "80");
});
test("calibration bin table shows predicted and observed frequencies", async () => {
  render(<CalibrationChart models={[model("current", .45, .5)]} />);
  const summary = screen.getAllByText("Calibration bin counts")[0];
  await userEvent.setup().click(summary);
  const panel = within(summary.closest("details")!);
  expect(panel.getByText("40–50%")).toBeVisible();
  expect(panel.getByText("45.0%")).toBeVisible();
  expect(panel.getByText("50.0%")).toBeVisible();
});
