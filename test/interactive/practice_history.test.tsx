import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import PracticeScreen from "../../app/javascript/apa/PracticeScreen.tsx";
import { game } from "./practice_detail_fixture.tsx";

const base = { revision: 1, player_name: "Me", opponent_name: "Alex", played_on: "2026-12-20", game_type: "eight_ball", race_unit: "racks", player_race_to: null, opponent_race_to: null, games: [], scores: { player: 0, opponent: 0 }, points: { player: 0, opponent: 0 }, track_scratches: true, innings: 0, player_defensive_shots: 0, opponent_defensive_shots: 0, player_scratches: 0, opponent_scratches: 0, point_order: "", can_choose_breaker: true, game_started: false };
const matches = [
  { ...base, id: 1 },
  { ...base, id: 2, opponent_name: "Sam", played_on: "2026-12-21", classification: "competitive", game_type: "nine_ball", race_unit: "points", player_race_to: 25, opponent_race_to: 25 },
  { ...base, id: 3, player_name: "Alex", opponent_name: "Sam", played_on: "2026-12-22", player_race_to: 3, opponent_race_to: 5 }
];
const response = (body: unknown, ok = true) => ({ ok, json: async () => body });
const button = (name: string) => screen.getByRole("button", { name });
async function setup(props = {}, records: object[] = matches, fetch = vi.fn().mockResolvedValue(response({ matches: records, practice_display_name: "Merk" }))) {
  vi.stubGlobal("fetch", fetch);
  render(<PracticeScreen section="history" {...props} />);
  await screen.findByRole("heading", { name: "History" });
  await waitFor(() => expect(screen.queryByText("Loading practice matches…")).not.toBeInTheDocument());
  return { user: userEvent.setup(), fetch };
}
const rows = () => screen.queryAllByRole("button", { name: "View" }).map(b => b.closest(".apa-practice-history")!.textContent);
const select = (user: ReturnType<typeof userEvent.setup>, label: string, value: string) => user.selectOptions(screen.getByLabelText(label, { exact: true }), value);

test.each([
  ["legacy default", matches[0], "2026-12-20 · 8-ball · Open-ended · Practice · In progress"],
  ["competitive points race", matches[1], "2026-12-21 · 9-ball · Race 25–25 (points) · Competitive · In progress"],
  ["explicit practice", { ...matches[2], classification: "practice" }, "2026-12-22 · 8-ball · Race 3–5 · Practice · In progress"],
  ["rotating session", {
    ...matches[0], classification: "competitive", finished: true, mixed_players: true, manually_finished: true,
    games: [game, { ...game, id: 2, game_number: 2, opponent_name: "Sam" }],
    scores: { player: 2, opponent: 0 },
  }, "2026-12-20 · 8-ball · Open-ended · Competitive · Session ended"],
])("displays classification in history and read-only match detail for %s", async (_case, record, summary) => {
  const { user } = await setup({}, [record]);
  expect(screen.getByText(summary, { selector: "small" })).toBeVisible();
  await user.click(button("View"));
  expect(screen.getByText(summary, { selector: "p.apa-muted" })).toBeVisible();
});

test.each([
  ["Classification", "practice", ["2026-12-20", "2026-12-22"]],
  ["Classification", "competitive", ["2026-12-21"]],
  ["Race format", "open", ["2026-12-20"]],
  ["Race format", "even", ["2026-12-21"]],
  ["Race format", "handicap", ["2026-12-22"]],
  ["Game", "eight_ball", ["2026-12-20", "2026-12-22"]],
  ["Game", "nine_ball", ["2026-12-21"]],
  ["Player", "Me", ["2026-12-20", "2026-12-21"]],
  ["Player", "Alex", ["2026-12-20", "2026-12-22"]],
  ["Against", "Sam", ["2026-12-21", "2026-12-22"]]
])("filters %s by %s", async (label, value, dates) => {
  const { user } = await setup();
  await select(user, label, value);
  expect(rows()).toHaveLength(dates.length);
  dates.forEach(date => expect(rows().some(row => row.includes(date))).toBe(true));
});

test("combines player and opponent filters", async () => {
  const { user } = await setup();
  await select(user, "Player", "Me");
  await select(user, "Against", "Sam");
  expect(rows()).toHaveLength(1);
  expect(rows()[0]).toContain("2026-12-21");
});

test("changing player resets opponent filter", async () => {
  const { user } = await setup();
  await select(user, "Against", "Sam");
  await select(user, "Player", "Alex");
  expect(screen.getByLabelText("Against")).toHaveValue("");
  expect(rows()).toHaveLength(2);
});

test("date range includes both boundaries", async () => {
  await setup();
  fireEvent.change(screen.getByLabelText("From"), { target: { value: "2026-12-21" } });
  fireEvent.change(screen.getByLabelText("Through"), { target: { value: "2026-12-22" } });
  expect(rows()).toHaveLength(2);
  expect(rows().join(" ")).not.toContain("2026-12-20");
  expect(screen.getByLabelText("From")).toHaveAttribute("max", "2026-12-22");
  expect(screen.getByLabelText("Through")).toHaveAttribute("min", "2026-12-21");
});

test("incompatible filters show empty state and clear restores records", async () => {
  const { user } = await setup();
  await select(user, "Classification", "competitive");
  await select(user, "Game", "eight_ball");
  expect(screen.getByText("No matching practice records yet.")).toBeVisible();
  await user.click(button("Clear filters"));
  expect(rows()).toHaveLength(3);
  expect(screen.getByLabelText("Classification")).toHaveValue("");
  expect(screen.getByLabelText("Game")).toHaveValue("");
});

test("initial filters restore a linked history view", async () => {
  await setup({ initialFilters: { player: "Me", opponent: "Sam", game: "nine_ball", classification: "competitive", format: "even", from: "2026-12-21", to: "2026-12-21" } });
  expect(rows()).toHaveLength(1);
  expect(rows()[0]).toContain("2026-12-21");
  expect(screen.getByLabelText("Against")).toHaveValue("Sam");
});

test("opening history record and returning preserves filters", async () => {
  const onCloseMatch = vi.fn();
  const { user } = await setup({ onCloseMatch });
  await select(user, "Game", "nine_ball");
  await user.click(button("View"));
  expect(screen.getByRole("heading", { name: "Merk vs Sam" })).toBeVisible();
  await user.click(button("← Practice overview"));
  expect(onCloseMatch).toHaveBeenCalledOnce();
  expect(screen.getByLabelText("Game")).toHaveValue("nine_ball");
  expect(rows()).toHaveLength(1);
});

test("opens a directly linked match", async () => {
  await setup({ resumeMatchId: "2" });
  expect(screen.getByRole("heading", { name: "Merk vs Sam" })).toBeVisible();
});

test("missing linked match reports error without hiding history", async () => {
  await setup({ resumeMatchId: "999" });
  expect(screen.getByRole("alert")).toHaveTextContent("This match is no longer available.");
  expect(rows()).toHaveLength(3);
});

test("deleting saved match sends revision and removes it from history", async () => {
  const fetch = vi.fn().mockResolvedValueOnce(response({ matches, practice_display_name: "Merk" })).mockResolvedValueOnce(response({ id: 1 }));
  const { user } = await setup({ resumeMatchId: "1" }, matches, fetch);
  await user.click(button("Delete match"));
  await user.click(button("Confirm"));
  await waitFor(() => expect(rows()).toHaveLength(2));
  expect(fetch).toHaveBeenLastCalledWith("/api/practice-matches/1", expect.objectContaining({ method: "PATCH", body: JSON.stringify({ action: "delete", revision: 1 }) }));
  expect(rows().join(" ")).not.toContain("2026-12-20");
});

test("failed match mutation retains record and reports server error", async () => {
  const fetch = vi.fn().mockResolvedValueOnce(response({ matches, practice_display_name: "Merk" })).mockResolvedValueOnce(response({ error: "Revision conflict" }, false));
  const { user } = await setup({ resumeMatchId: "1" }, matches, fetch);
  await user.click(button("Delete match"));
  await user.click(button("Confirm"));
  expect(await screen.findByText("Revision conflict")).toBeVisible();
  expect(button("Confirm")).toBeVisible();
  expect(screen.getByRole("heading", { name: "Merk vs Alex" })).toBeVisible();
});
