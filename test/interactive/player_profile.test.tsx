import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import PlayerProfileScreen from "../../app/javascript/apa/PlayerProfileScreen.tsx";

const membership = { team_external_id: "12", team_name: "Test Team", session_name: "Fall" };
const base = { ...membership, opponent_team_name: "Other Team", skill_level: 3, opponent_skill_level: 4, opponent_alias_external_id: "2", opponent_name: "Opponent One", racks_won: 2, opponent_racks_won: 1 };
const profile = { name: "Test Player", alias_external_id: "1", memberships: [membership], scores: [
  { ...base, external_id: "10", match_external_id: "20", starts_at: "2026-01-02", won: true, points: 3, opponent_points: 0 },
  { ...base, external_id: "11", match_external_id: "21", starts_at: "2026-01-01", won: false, points: 1, opponent_points: 2, opponent_skill_level: 5, opponent_alias_external_id: "3", opponent_name: "Opponent Two" }
] };
const scrollDescriptor = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollIntoView");
beforeEach(() => { if (!HTMLElement.prototype.scrollIntoView) Object.defineProperty(HTMLElement.prototype, "scrollIntoView", { configurable: true, value: vi.fn() }); });
afterEach(() => { if (scrollDescriptor) Object.defineProperty(HTMLElement.prototype, "scrollIntoView", scrollDescriptor); else Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView"); });
function setup(body: unknown = profile, ok = true) {
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok, json: async () => body })));
  render(<MemoryRouter initialEntries={["/players/1"]}><Routes><Route path="/players/:aliasId" element={<PlayerProfileScreen />} /></Routes></MemoryRouter>);
  return userEvent.setup();
}
const section = (name: string) => within(screen.getByRole("heading", { name }).closest("section")!);
const history = () => section("Individual match history");
test("profile displays imported metrics and dated skill progression", async () => {
  setup();
  expect(await screen.findByRole("heading", { name: "Test Player" })).toBeVisible();
  expect(screen.getByRole("button", { name: "View matches contributing to Win rate" })).toHaveTextContent("50%");
  expect(screen.getByRole("button", { name: "View matches contributing to Points per match" })).toHaveTextContent("2.00");
  expect(screen.getByRole("img", { name: "Recorded skill levels over time" })).toBeVisible();
  expect(history().getAllByRole("link", { name: "Match details" })).toHaveLength(2);
});
test("win and loss drilldowns show only contributing matches and can reset", async () => {
  const user = setup();
  await screen.findByRole("heading", { name: "Test Player" });
  await user.click(screen.getByRole("button", { name: "View matches contributing to Wins" }));
  expect(history().getByRole("status")).toHaveTextContent("Wins · 1 contributing matches");
  expect(history().queryByRole("link", { name: "Opponent Two" })).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "View matches contributing to Losses" }));
  expect(history().getByRole("link", { name: "Opponent Two" })).toBeVisible();
  await user.click(history().getByRole("button", { name: "Show all filtered matches" }));
  expect(history().getAllByRole("link", { name: "Match details" })).toHaveLength(2);
});
test("opponent skill and head-to-head drilldowns respect filters", async () => {
  const user = setup();
  await screen.findByRole("heading", { name: "Test Player" });
  await user.click(section("Matchup performance").getAllByRole("button", { name: "View matches" })[0]);
  expect(history().getByRole("status")).toHaveTextContent("vs SL 4 · 1 contributing matches");
  const row = section("Head-to-head records").getByRole("rowheader", { name: "Opponent Two" }).closest("tr")!;
  await user.click(within(row).getByRole("button"));
  expect(history().getByRole("status")).toHaveTextContent("vs Opponent Two · 1 contributing matches");
  await user.selectOptions(screen.getByLabelText("Opponent skill level"), "4");
  expect(history().queryByRole("status")).not.toBeInTheDocument();
  expect(history().getByRole("link", { name: "Opponent One" })).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Clear filters" }));
  expect(history().getAllByRole("link", { name: "Match details" })).toHaveLength(2);
});
test("empty profile does not invent results or skill levels", async () => {
  setup({ ...profile, memberships: [], scores: [] });
  expect(await screen.findByText("No imported memberships")).toBeVisible();
  expect(screen.getByText("No dated skill-level results.")).toBeVisible();
  expect(history().getByText("No imported results for this selection.")).toBeVisible();
});
test("profile request failure offers return to directory", async () => {
  setup({ error: "Player unavailable" }, false);
  expect(await screen.findByRole("alert")).toHaveTextContent("Player unavailable");
  expect(screen.getByRole("link", { name: "Back to players" })).toHaveAttribute("href", "/players");
});

test("filtered aggregate drilldowns retain exact source match links", async () => {
  const user = setup({...profile, scores:[...profile.scores,{...base, external_id:"12",match_external_id:"22",team_external_id:"13",team_name:"Second Team",starts_at:"2025-12-31",won:true,points:2,opponent_points:1}]});
  await screen.findByRole("heading",{name:"Test Player"});
  await user.selectOptions(screen.getByLabelText("Team"),"12");
  await user.selectOptions(screen.getByLabelText("Opponent skill level"),"4");
  expect(screen.getByRole("button",{name:"View matches contributing to Points earned"})).toHaveTextContent("3");
  await user.click(screen.getByRole("button",{name:"View matches contributing to Points earned"}));
  expect(history().getByRole("status")).toHaveTextContent("Points earned · 1 contributing matches");
  expect(history().getByRole("link",{name:"Match details"})).toHaveAttribute("href","/matches/12/20");
});

test("profile header uses synchronized skill while match history retains match-time skill", async () => {
  setup({ ...profile, skill_level: 5, skill_level_source: "roster" });
  expect(await screen.findByText("SL 5", { selector: ".apa-profile-level" })).toBeVisible();
  expect(screen.getByText(/Latest synchronized roster skill level/)).toBeVisible();
  expect(history().getAllByRole("link", { name: "Match details" })).toHaveLength(2);
});
test("profile displays an assigned roster skill even with no imported matches", async () => {
  setup({ ...profile, scores: [], skill_level: 4, skill_level_source: "roster" });
  expect(await screen.findByText("SL 4", { selector: ".apa-profile-level" })).toBeVisible();
  expect(screen.getByText("No imported matches.")).toBeVisible();
});
