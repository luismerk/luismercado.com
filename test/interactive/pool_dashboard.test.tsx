import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, test, vi } from "vitest";
import PoolApp from "../../app/javascript/pool/PoolApp.tsx";
import OfficialComparison from "../../app/javascript/pool/OfficialComparison.tsx";

const base = { revision: 1, player_name: "Me", opponent_name: "Alex", played_on: "2025-12-20", game_type: "eight_ball", race_unit: "racks", player_race_to: 1, opponent_race_to: 1, games: [], scores: { player: 0, opponent: 0 }, points: { player: 0, opponent: 0 }, track_scratches: true, innings: 0, player_defensive_shots: 0, opponent_defensive_shots: 0, player_scratches: 0, opponent_scratches: 0, point_order: "", can_choose_breaker: true, game_started: false };
const game = { id: 1, game_number: 1, player_name: "Me", opponent_name: "Alex", winner: "player", breaker: "player", innings: 2, player_defensive_shots: 0, opponent_defensive_shots: 0, player_scratches: 0, opponent_scratches: 0, point_order: "", finish_reason: "eight_made" };
const matches = [
  { ...base, id: 1, finished: true, winner: "player", games: [game], scores: { player: 1, opponent: 0 } },
  { ...base, id: 2, opponent_name: "Sam", played_on: "2025-12-21", classification: "competitive", game_type: "nine_ball", race_unit: "points", player_race_to: 25, opponent_race_to: 25, finished: true, winner: "opponent", games: [{ ...game, id: 2, opponent_name: "Sam", winner: "opponent", point_order: "11112222" }], points: { player: 4, opponent: 25 }, scores: { player: 0, opponent: 1 } },
  { ...base, id: 3, played_on: "2025-12-22", player_race_to: null, opponent_race_to: null }
];
const practice = { matches, practice_display_name: "Merk" };
const league = { teams: [{ team_name: "Own", players: [{ name: "Official Alex", matches_played: 4, matches_won: 3 }, { name: "Unknown" }] }] };
const response = (body: unknown, ok = true) => ({ ok, json: async () => body });
afterEach(() => localStorage.clear());
function setup(path = "/", data: unknown = practice, props = {}) {
  localStorage.setItem("pool-color-theme", "light");
  vi.stubGlobal("fetch", vi.fn().mockImplementation(url => Promise.resolve(response(url === "/api/official-comparison" ? league : data))));
  render(<MemoryRouter initialEntries={[path]}><PoolApp logoutPath="/logout" logoutToken="synthetic" {...props} /></MemoryRouter>);
  return userEvent.setup();
}
const metric = (label: string) => screen.getByText(label, { exact: true }).parentElement;
const select = (user: ReturnType<typeof userEvent.setup>, label: string, value: string) => user.selectOptions(screen.getByLabelText(label, { exact: true }), value);
const detail = (name: string) => within(within(screen.getByRole("heading", { name: "Head-to-head" }).closest("section")!).getByText(name, { exact: true }).closest(".apa-practice-history")!).getByRole("button", { name: "Details" });

test("overview shows active match resume link and display name", async () => {
  setup();
  expect(await screen.findByText("1 unfinished match")).toBeVisible();
  expect(screen.getByRole("link", { name: "Resume" })).toHaveAttribute("href", "/play?match=3");
  expect(screen.getByText(/Merk vs Alex · 2025-12-22/)).toBeVisible();
});
test("overview classification filters active and completed sessions", async () => {
  const user = setup();
  await screen.findByText("1 unfinished match");
  await select(user, "Classification", "competitive");
  expect(screen.getByText("0 unfinished matches")).toBeVisible();
  expect(screen.getByText(/4–25 pts/)).toBeVisible();
  expect(screen.queryByRole("link", { name: "Resume" })).not.toBeInTheDocument();
});
test("overview practice classification excludes competitive sessions", async () => {
  const user = setup();
  await screen.findByText("1 unfinished match");
  await select(user, "Classification", "practice");
  expect(metric("Completed matches")).toHaveTextContent("1");
  expect(screen.queryByText(/4–25 pts/)).not.toBeInTheDocument();
});
test("overview empty data shows no completed sessions", async () => {
  setup("/", { matches: [] });
  expect(await screen.findByText("No completed sessions yet.")).toBeVisible();
  expect(metric("Match win rate")).toHaveTextContent("—");
});
test("overview retry reloads after failed request", async () => {
  localStorage.setItem("pool-color-theme", "light");
  const fetch = vi.fn().mockResolvedValueOnce(response({}, false)).mockResolvedValueOnce(response(practice));
  vi.stubGlobal("fetch", fetch);
  render(<MemoryRouter><PoolApp /></MemoryRouter>);
  expect(await screen.findByRole("alert")).toHaveTextContent("Unable to load matches.");
  await userEvent.setup().click(screen.getByRole("button", { name: "Retry" }));
  expect(await screen.findByText("1 unfinished match")).toBeVisible();
  expect(fetch).toHaveBeenCalledTimes(2);
});
test("overview resume navigates directly to active match", async () => {
  const user = setup();
  await user.click(await screen.findByRole("link", { name: "Resume" }));
  expect(await screen.findByRole("heading", { name: "Merk vs Alex" })).toBeVisible();
});
test("overview completed session links open saved match", async () => {
  const user = setup();
  await screen.findByText("1 unfinished match");
  await user.click(screen.getAllByRole("link", { name: "View match" })[0]);
  expect(await screen.findByRole("heading", { name: "Merk vs Alex" })).toBeVisible();
});
test("players default to self and list tracked opponents", async () => {
  setup("/players");
  expect(await screen.findByRole("heading", { name: "Merk" })).toBeVisible();
  expect(detail("Alex")).toBeVisible();
  expect(detail("Sam")).toBeVisible();
});
test("player selection changes perspective and clears opponent details", async () => {
  const user = setup("/players");
  await screen.findByRole("heading", { name: "Merk" });
  await user.click(detail("Alex"));
  expect(screen.getByRole("heading", { name: "Merk vs Alex" })).toBeVisible();
  await select(user, "Player", "Alex");
  expect(screen.getByRole("heading", { name: "Alex" })).toBeVisible();
  expect(screen.queryByRole("heading", { name: "Merk vs Alex" })).not.toBeInTheDocument();
});
test("head-to-head discipline filters opponents", async () => {
  const user = setup("/players");
  await screen.findByRole("heading", { name: "Merk" });
  await select(user, "Game type", "nine_ball");
  expect(detail("Sam")).toBeVisible();
  expect(screen.getAllByRole("button", { name: "Details" })).toHaveLength(1);
});
test("head-to-head details toggle closed", async () => {
  const user = setup("/players");
  await screen.findByRole("heading", { name: "Merk" });
  await user.click(detail("Alex"));
  expect(detail("Alex")).toHaveAttribute("aria-pressed", "true");
  await user.click(detail("Alex"));
  expect(detail("Alex")).toHaveAttribute("aria-pressed", "false");
});
test("head-to-head history link preserves classification and discipline", async () => {
  const user = setup("/players");
  await screen.findByRole("heading", { name: "Merk" });
  await select(user, "Classification", "competitive");
  await select(user, "Game type", "nine_ball");
  await user.click(detail("Sam"));
  expect(screen.getByRole("link", { name: "View head-to-head history" })).toHaveAttribute("href", "/history?player=Me&opponent=Sam&game=nine_ball&classification=competitive");
});
test("empty player history has explicit empty states", async () => {
  setup("/players", { matches: [] });
  expect(await screen.findByText("No completed racks against tracked opponents.")).toBeVisible();
  expect(screen.getByText("No sessions yet.")).toBeVisible();
});
test("admin settings exposes invitation management", async () => {
  setup("/settings", practice, { admin: true });
  expect(screen.getByRole("link", { name: "Manage practice invitations" })).toHaveAttribute("href", "/admin/practice-invitations");
  await screen.findByLabelText("My default player name");
});
test("unknown route shows page not found", () => {
  setup("/unknown");
  expect(screen.getByRole("heading", { name: "Page not found" })).toBeVisible();
});
async function comparison(data = league, records = practice) {
  vi.stubGlobal("fetch", vi.fn().mockImplementation(url => Promise.resolve(response(url === "/api/official-comparison" ? data : records))));
  render(<OfficialComparison />);
  const user = userEvent.setup();
  await screen.findByLabelText("Official team / player");
  return user;
}
test("official comparison requires explicit player selection", async () => {
  await comparison();
  expect(screen.queryByRole("table")).not.toBeInTheDocument();
  expect(screen.getByLabelText("Official team / player")).toHaveValue("");
});
test("official comparison excludes competitive and unfinished matches", async () => {
  const user = await comparison();
  await select(user, "Official team / player", "0:0");
  const row = screen.getByRole("row", { name: /Matches played/ });
  expect(within(row).getAllByRole("cell").map(cell => cell.textContent)).toEqual(["4", "1"]);
  expect(screen.getByText("75.0%")).toBeVisible();
});
test("official comparison changes practice perspective independently", async () => {
  const user = await comparison();
  await select(user, "Official team / player", "0:0");
  await select(user, "Practice player", "Alex");
  const row = screen.getByRole("row", { name: /Matches won/ });
  expect(within(row).getAllByRole("cell").map(cell => cell.textContent)).toEqual(["3", "0"]);
});
test("unknown official statistics remain unknown", async () => {
  const user = await comparison();
  await select(user, "Official team / player", "0:1");
  expect(within(screen.getByRole("table")).getAllByText("—")).toHaveLength(3);
});
test("official comparison reports unavailable synchronized data", async () => {
  vi.stubGlobal("fetch", vi.fn().mockImplementation(url => Promise.resolve(response(url === "/api/official-comparison" ? { teams: [] } : practice))));
  render(<OfficialComparison />);
  expect(await screen.findByText("No synchronized official player statistics available for this account.")).toBeVisible();
});
