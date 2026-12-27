import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, test, vi } from "vitest";
import LineupsScreen, { TeamLineups } from "../../app/javascript/apa/LineupsScreen.tsx";

const players = Array.from({ length: 6 }, (_, i) => ({ name: "Player " + (i + 1), skill_level: 3, external_id: String(i + 1) }));
const team = { external_id: "12", name: "Own", in_latest_sync: true, last_seen_at: "2025-01-01", players };
const match = { external_id: "99", week: 2, starts_at: "2099-01-01", home: { external_id: "12", name: "Own" }, away: { external_id: "13", name: "Rival" } };
const empty = { availability: {}, required_player_ids: [], lineup_player_ids: [] };
const response = (body: unknown, ok = true, status = 200) => ({ ok, status, json: async () => body });
afterEach(() => sessionStorage.clear());
function direct(roster: React.ComponentProps<typeof TeamLineups>["team"]["players"] = players, props = {}, plan: object = empty) {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response(plan)));
  render(<MemoryRouter><TeamLineups team={{ ...team, players: roster }} {...props} /></MemoryRouter>);
  return userEvent.setup();
}
function page(teams: object[], path = "/lineups", result = response({ teams })) {
  vi.stubGlobal("fetch", vi.fn().mockImplementation(url => Promise.resolve(url === "/api/league-snapshot" ? result : response(empty))));
  render(<MemoryRouter initialEntries={[path]}><LineupsScreen /></MemoryRouter>);
  return userEvent.setup();
}
const group = (name: string) => within(screen.getByRole("group", { name }));
const strategy = (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole("button", { name: "Continue to matchup strategy" }));
test("empty roster provides synchronization navigation", () => {
  direct([]);
  expect(screen.getByText(/This team has no synchronized roster/)).toBeVisible();
  expect(screen.getByRole("link", { name: "View teams" })).toHaveAttribute("href", "/team");
});
test("oversized roster is rejected", () => {
  direct(Array.from({ length: 9 }, (_, i) => ({ name: "P" + i, external_id: String(i), skill_level: 3 })));
  expect(screen.getByText(/exceeds the supported eight-player roster size/)).toBeVisible();
});
test("scheduled match requires synchronized player identifiers", async () => {
  direct([{ name: "Unlinked", skill_level: 3 }], { match });
  expect(await screen.findByText(/obtain player identifiers before saving/)).toBeVisible();
});
test("unrated player is eligible at provisional skill three", () => {
  direct([{ ...players[0], skill_level: null }, ...players.slice(1)]);
  expect(group("Player 1").getByText("Provisional SL3")).toBeVisible();
  expect(group("Player 1").getByRole("checkbox", { name: "Must play" })).toBeEnabled();
  expect(screen.getByText(/6 eligible · 6 legal lineups/)).toBeVisible();
});
test("invalid skill level is excluded from legal lineups", () => {
  direct([{ ...players[0], skill_level: 8 }, ...players.slice(1)]);
  expect(group("Player 1").getByRole("checkbox", { name: "Must play" })).toBeDisabled();
  expect(screen.getByText(/5 eligible · 1 legal lineups/)).toBeVisible();
});
test("skill cap rejects five high-rated players", async () => {
  const user = direct(players.slice(0, 5).map(p => ({ ...p, skill_level: 5 })));
  await strategy(user);
  expect(screen.getByText("No legal five-player lineup fits these selections.")).toBeVisible();
});
test("three seniors are illegal even under the skill cap", async () => {
  const user = direct(players.slice(0, 5).map((p, i) => ({ ...p, skill_level: i < 3 ? 6 : 2 })));
  await strategy(user);
  expect(screen.getByText("No legal five-player lineup fits these selections.")).toBeVisible();
});
test("six required players yield no legal lineup", async () => {
  const user = direct();
  for (const p of players) await user.click(group(p.name).getByRole("checkbox", { name: "Must play" }));
  await strategy(user);
  expect(screen.getByText("No legal five-player lineup fits these selections.")).toBeVisible();
});
test("expand and collapse all legal lineups", async () => {
  const user = direct();
  await strategy(user);
  const table = screen.getByRole("table");
  expect(within(table).getAllByRole("row")).toHaveLength(6);
  await user.click(screen.getByRole("button", { name: "Show all 6 lineups" }));
  expect(within(table).getAllByRole("row")).toHaveLength(7);
  await user.click(screen.getByRole("button", { name: "Show top 5" }));
  expect(within(table).getAllByRole("row")).toHaveLength(6);
});
test("unscheduled planning has no save controls", async () => {
  const user = direct();
  await strategy(user);
  expect(screen.queryByRole("button", { name: /Save/ })).not.toBeInTheDocument();
});
test("invalid saved lineup can be cleared", async () => {
  const user = direct(players, { match }, { ...empty, lineup_player_ids: ["1","2","3","4","99"] });
  await screen.findByText(/6 eligible · 6 legal lineups/);
  await strategy(user);
  expect(screen.getByRole("alert")).toHaveTextContent("Saved lineup no longer fits.");
  await user.click(screen.getByRole("button", { name: "Clear lineup" }));
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});
test("selected sixth lineup stays visible when alternatives collapse", async () => {
  const user = direct(players, { match });
  await screen.findByText(/6 eligible · 6 legal lineups/);
  await strategy(user);
  await user.click(screen.getByRole("button", { name: "Show all 6 lineups" }));
  await user.click(screen.getAllByRole("button", { name: "Select" })[5]);
  await user.click(screen.getByRole("button", { name: "Show top 5" }));
  expect(screen.getByRole("button", { name: "Selected" })).toBeVisible();
  expect(within(screen.getByRole("table")).getAllByRole("row")).toHaveLength(7);
});
test("planner reports empty synchronized teams", async () => {
  page([]);
  expect(await screen.findByText("No synchronized teams yet.")).toBeVisible();
});
test("planner reports server error", async () => {
  page([], "/lineups", response({ error: "Snapshot unavailable" }, false, 500));
  expect(await screen.findByRole("alert")).toHaveTextContent("Snapshot unavailable");
});
test("planner reports expired session", async () => {
  page([], "/lineups", response({}, false, 401));
  expect(await screen.findByRole("alert")).toHaveTextContent("Your session expired. Sign in again.");
});
test("inactive team session disables planning", async () => {
  page([{ ...team, in_latest_sync: false }], "/lineups?team=12");
  expect(await screen.findByText(/Lineup planning is unavailable/)).toBeVisible();
  expect(screen.queryByRole("heading", { name: "Match workflow" })).not.toBeInTheDocument();
});
test("completed schedule disables planning", async () => {
  page([{ ...team, schedule: { matches: [{ ...match, status: "COMPLETED" }] } }]);
  expect(await screen.findByText(/Lineup planning is unavailable/)).toBeVisible();
});
test("explicit missing match reports schedule error", async () => {
  page([team], "/lineups?team=12&match=missing");
  expect(await screen.findByRole("alert")).toHaveTextContent("Scheduled match not found.");
});
test("planner without upcoming match permits temporary planning", async () => {
  page([team]);
  expect(await screen.findByText(/No upcoming match synchronized for this team/)).toBeVisible();
  expect(screen.getByRole("heading", { name: "Match workflow" })).toBeVisible();
});
test("team selection clears explicit match query and persists new team", async () => {
  const user = page([team, { ...team, external_id: "14", name: "Other" }], "/lineups?team=12&match=missing");
  await screen.findByRole("alert");
  await user.selectOptions(screen.getByLabelText("Team"), "14");
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Match workflow" })).toBeVisible();
  expect(sessionStorage.getItem("apa.selectedTeam")).toBe("14");
});
