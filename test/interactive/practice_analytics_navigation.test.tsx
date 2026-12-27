import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import PracticeScreen from "../../app/javascript/apa/PracticeScreen.tsx";

const game = { id: 1, game_number: 1, player_name: "Me", opponent_name: "Alex", winner: "player", breaker: "player", innings: 2, player_defensive_shots: 0, opponent_defensive_shots: 0, player_scratches: 0, opponent_scratches: 0, point_order: "", finish_reason: "eight_made" };
const base = { id: 1, revision: 1, player_name: "Me", opponent_name: "Alex", played_on: "2026-12-20", game_type: "eight_ball", race_unit: "racks", player_race_to: null, opponent_race_to: null, games: [game, { ...game, id: 2, game_number: 2, winner: "opponent", finish_reason: "eight_scratch", player_scratches: 1 }], scores: { player: 1, opponent: 1 }, points: { player: 0, opponent: 0 }, track_scratches: true, innings: 0, player_defensive_shots: 0, opponent_defensive_shots: 0, player_scratches: 0, opponent_scratches: 0, point_order: "", can_choose_breaker: true, game_started: false };
const nine = { ...base, id: 2, opponent_name: "Sam", played_on: "2026-12-21", game_type: "nine_ball", race_unit: "points", games: [{ ...game, id: 3, opponent_name: "Sam", point_order: "11112211", finish_reason: null }], scores: { player: 1, opponent: 0 }, points: { player: 6, opponent: 2 } };
const button = (name: string) => screen.getByRole("button", { name });
const heading = (name: string) => screen.getByRole("heading", { name });
async function setup(props = {}, matches = [base, nine]) {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ matches, practice_display_name: "Merk" }) }));
  render(<PracticeScreen section="analytics" initialFilters={{ from: "2026-12-01", to: "2026-12-26" }} {...props} />);
  await screen.findByRole("heading", { name: "Filter history and statistics" });
  return userEvent.setup();
}
const section = (name: string) => heading(name).closest("section")!;
const select = (user: ReturnType<typeof userEvent.setup>, label: string, value: string) => user.selectOptions(screen.getByLabelText(label, { exact: true }), value);

test("overview presents period comparison and selected player statistics", async () => {
  await setup();
  expect(heading("Period comparison")).toBeVisible();
  expect(heading("Merk practice statistics")).toBeVisible();
  expect(button("Overview")).toHaveAttribute("aria-pressed", "true");
});

test.each([["8-ball", "eight_ball"], ["9-ball", "nine_ball"]])("discipline category %s locks matching game filter", async (label, value) => {
  const user = await setup();
  await user.click(button(label));
  expect(screen.getByLabelText("Game")).toHaveValue(value);
  expect(screen.getByLabelText("Game")).toBeDisabled();
  expect(button(label)).toHaveAttribute("aria-pressed", "true");
});

test("returning to overview restores prior manual discipline filter", async () => {
  const user = await setup();
  await select(user, "Game", "nine_ball");
  await user.click(button("8-ball"));
  await user.click(button("Overview"));
  expect(screen.getByLabelText("Game")).toHaveValue("nine_ball");
  expect(screen.getByLabelText("Game")).toBeEnabled();
});

test("eight-ball analysis reports avoidable loss reasons", async () => {
  const user = await setup();
  await user.click(button("8-ball"));
  expect(heading("8-ball finish analysis")).toBeVisible();
  expect(screen.getByText("1 of 1 losses with known finish reasons (100.0%)")).toBeVisible();
  expect(heading("Recent avoidable loss rate")).toBeVisible();
});

test("nine-ball category displays efficiency and excludes eight-ball finish analysis", async () => {
  const user = await setup();
  await user.click(button("9-ball"));
  expect(heading("9-ball efficiency by rack outcome")).toBeVisible();
  expect(screen.queryByRole("heading", { name: "8-ball finish analysis" })).not.toBeInTheDocument();
});

test("performance category shows consistency and rolling trends", async () => {
  const user = await setup();
  await user.click(button("Performance"));
  expect(heading("Consistency and streaks")).toBeVisible();
  expect(heading("Rolling performance trends")).toBeVisible();
  expect(heading("Individual match performance")).toBeVisible();
});

test.each([["innings", "Innings per rack"], ["defenses", "Defenses per rack"], ["scratches", "Scratches per tracked rack"], ["points", "9-ball points per inning"], ["matchWinRate", "Completed match result"]])("individual performance selects %s", async (value, label) => {
  const user = await setup();
  await user.click(button("Performance"));
  const panel = within(section("Individual match performance"));
  await user.selectOptions(panel.getByLabelText("Metric"), value);
  expect(panel.getByText(new RegExp(label + " uses a shared"))).toBeVisible();
});

test("individual performance changes recent session limit", async () => {
  const user = await setup();
  await user.click(button("Performance"));
  const panel = within(section("Individual match performance"));
  await user.selectOptions(panel.getByLabelText("Recent sessions"), "10");
  expect(panel.getByLabelText("Recent sessions")).toHaveValue("10");
  expect(panel.getByText(/Last 2 qualifying sessions/)).toBeVisible();
});

test("opponent analytics includes both recorded opponents", async () => {
  const user = await setup();
  await user.click(button("Opponents"));
  const table = within(section("Head-to-head"));
  expect(table.getByRole("rowheader", { name: "Alex" })).toBeVisible();
  expect(table.getByRole("rowheader", { name: "Sam" })).toBeVisible();
});

test("opponent filter narrows head-to-head rows", async () => {
  const user = await setup();
  await user.click(button("Opponents"));
  await select(user, "Against", "Sam");
  const table = within(section("Head-to-head"));
  expect(table.queryByRole("rowheader", { name: "Alex" })).not.toBeInTheDocument();
  expect(table.getByRole("rowheader", { name: "Sam" })).toBeVisible();
});

test("records category links to a source match", async () => {
  const user = await setup();
  await user.click(button("Records"));
  expect(heading("Personal records")).toBeVisible();
  await user.click(screen.getAllByRole("button", { name: "View source match" })[0]);
  expect(screen.getByRole("button", { name: "← Practice overview" })).toBeVisible();
  await user.click(button("← Practice overview"));
  expect(heading("Personal records")).toBeVisible();
});

test("activity category changes calendar metric", async () => {
  const user = await setup();
  await user.click(button("Activity"));
  expect(button("2026-12-20: 2 racks")).toBeVisible();
  await select(user, "Activity metric", "matches");
  expect(button("2026-12-20: 1 matches")).toBeVisible();
});

test("activity day selection sets exact date filter", async () => {
  const user = await setup();
  await user.click(button("Activity"));
  await user.click(button("2026-12-20: 2 racks"));
  await user.click(button("Filter history to this day"));
  expect(screen.getByLabelText("From")).toHaveValue("2026-12-20");
  expect(screen.getByLabelText("Through")).toHaveValue("2026-12-20");
});

test("activity history link forwards selected filters", async () => {
  const onViewHistory = vi.fn();
  const user = await setup({ onViewHistory });
  await user.click(button("Activity"));
  await select(user, "Against", "Alex");
  await select(user, "Game", "eight_ball");
  await user.click(button("View matching history"));
  expect(onViewHistory).toHaveBeenCalledExactlyOnceWith({ from: "2026-12-01", to: "2026-12-26", game: "eight_ball", player: "Me", opponent: "Alex", classification: "", format: "" });
});

test("empty performance data displays no qualifying sessions", async () => {
  const user = await setup({}, []);
  await user.click(button("Performance"));
  expect(screen.getByText("No qualifying sessions.")).toBeVisible();
  expect(screen.queryByRole("heading", { name: "Rolling performance trends" })).not.toBeInTheDocument();
});
