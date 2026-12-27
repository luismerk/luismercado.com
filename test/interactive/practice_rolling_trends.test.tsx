import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import { RollingTrends } from "../../app/javascript/apa/PracticeScreen.tsx";

const row = (racks: number, winRate: number, extra = {}) => ({ date: "2026-12-20", racks, winRate, innings: 3.5, defenses: 1.2, scratches: 0.8, scratchRacks: 4, pointsPerInning: 2.4, nineRacks: 3, ...extra });
const rolling = [{ size: 10, rows: [row(10, 60)] }, { size: 25, rows: [row(15, 40), row(25, 64)] }, { size: 50, rows: [row(50, 70)] }];
const rollingMatches = [{ size: 5, rows: [row(5, 80)] }, { size: 10, rows: [row(10, 50)] }, { size: 25, rows: [row(25, 72)] }];
function setup(props = {}) {
  render(<RollingTrends rolling={rolling} rollingMatches={rollingMatches} {...props} />);
  return userEvent.setup();
}
const select = (user: ReturnType<typeof userEvent.setup>, label: string, value: string) => user.selectOptions(screen.getByLabelText(label), value);
const chart = () => screen.getByRole("img");

test("default rack trend uses 25-rack window and plots both observations", () => {
  setup();
  expect(screen.getByLabelText("Window")).toHaveValue("25");
  expect(chart()).toHaveAccessibleName("Rack win rate (%) over the last 2 qualifying racks");
  expect(chart().querySelectorAll("circle")).toHaveLength(2);
  expect(chart().querySelectorAll("line")).toHaveLength(1);
  expect(screen.getByText("64.0%")).toBeVisible();
});

test.each([["10", "60.0%"], ["50", "70.0%"]])("switches rack window to %s", async (size, rate) => {
  const user = setup();
  await select(user, "Window", size);
  expect(screen.getByText(rate)).toBeVisible();
  expect(chart().querySelectorAll("circle")).toHaveLength(1);
});

test.each([
  ["innings", "Innings per rack", "3.5"],
  ["defenses", "Defenses per rack", "1.2"],
  ["scratches", "Scratches per tracked rack", "0.8"],
  ["pointsPerInning", "9-ball points per inning", "2.4"]
])("switches rack metric to %s", async (metric, label, value) => {
  const user = setup();
  await select(user, "Metric", metric);
  expect(chart()).toHaveAccessibleName(label + " over the last 2 qualifying racks");
  expect(screen.getByText(value, { selector: "strong" })).toBeVisible();
});

test("scratch trend identifies tracked rack count", async () => {
  const user = setup();
  await select(user, "Metric", "scratches");
  expect(screen.getByText(/4 tracked/)).toBeVisible();
});

test("points trend identifies eligible nine-ball racks", async () => {
  const user = setup();
  await select(user, "Metric", "pointsPerInning");
  expect(screen.getByText(/3 eligible 9-ball racks/)).toBeVisible();
});

test("switches to completed match trend and hides rack metrics", async () => {
  const user = setup();
  await select(user, "Basis", "matches");
  expect(screen.queryByLabelText("Metric")).not.toBeInTheDocument();
  expect(screen.getByLabelText("Window")).toHaveValue("10");
  expect(chart()).toHaveAccessibleName("Match win rate over the last 1 qualifying matches");
  expect(screen.getByText("50.0%")).toBeVisible();
});

test.each([["5", "80.0%"], ["25", "72.0%"]])("switches completed match window to %s", async (size, rate) => {
  const user = setup();
  await select(user, "Basis", "matches");
  await select(user, "Window", size);
  expect(screen.getByText(rate)).toBeVisible();
});

test("preserves independent window and metric selections across basis changes", async () => {
  const user = setup();
  await select(user, "Window", "50");
  await select(user, "Metric", "defenses");
  await select(user, "Basis", "matches");
  await select(user, "Window", "5");
  await select(user, "Basis", "racks");
  expect(screen.getByLabelText("Window")).toHaveValue("50");
  expect(screen.getByLabelText("Metric")).toHaveValue("defenses");
  await select(user, "Basis", "matches");
  expect(screen.getByLabelText("Window")).toHaveValue("5");
});

test("missing scratch data hides chart without losing other metrics", async () => {
  const user = setup({ rolling: rolling.map(w => ({ ...w, rows: w.rows.map(r => ({ ...r, scratches: null, scratchRacks: 0 })) })) });
  await select(user, "Metric", "scratches");
  expect(screen.queryByRole("img")).not.toBeInTheDocument();
  expect(screen.getByText("No recorded data for this metric.")).toBeVisible();
  await select(user, "Metric", "innings");
  expect(chart()).toBeVisible();
});

test("missing observations break chart lines rather than interpolating", async () => {
  const user = setup({ rolling: [{ size: 25, rows: [row(1, 100), row(2, 50, { scratches: null }), row(3, 66)] }] });
  await select(user, "Metric", "scratches");
  expect(chart().querySelectorAll("circle")).toHaveLength(2);
  expect(chart().querySelectorAll("line")).toHaveLength(0);
});

test("zero win rate remains a recorded observation", () => {
  setup({ rolling: [{ size: 25, rows: [row(5, 0)] }] });
  expect(screen.getByText("0.0%")).toBeVisible();
  expect(chart().querySelectorAll("circle")).toHaveLength(1);
});

test("empty rack window can switch to populated match history", async () => {
  const user = setup({ rolling: [{ size: 25, rows: [] }] });
  expect(screen.getByText("No recorded data for this metric.")).toBeVisible();
  await select(user, "Basis", "matches");
  expect(chart()).toBeVisible();
});

test("empty completed match window does not hide rack history", async () => {
  const user = setup({ rollingMatches: [{ size: 10, rows: [] }] });
  await select(user, "Basis", "matches");
  expect(screen.getByText("No recorded data for this metric.")).toBeVisible();
  await select(user, "Basis", "racks");
  expect(chart()).toBeVisible();
});

test("chart tooltips retain date and observation size", () => {
  setup();
  expect(chart().querySelector("circle title")!.textContent).toBe("2026-12-20: 40.0 (15 racks)");
});

test("completed match explanation distinguishes ties and rotating sessions", async () => {
  const user = setup();
  await select(user, "Basis", "matches");
  expect(screen.getByText(/Ties count as non-wins; rotating sessions are excluded/)).toBeVisible();
});
