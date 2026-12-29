import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { expect, test, vi } from "vitest";
import PlayerDirectoryScreen from "../../app/javascript/apa/PlayerDirectoryScreen.tsx";

const membership = (id: string, session: string) => ({ team_external_id: id, team_name: "Team " + id, session_external_id: session, session_name: "Session " + session });
const players = [
  { alias_external_id: "1", name: "Alex", skill_level: 3, played: 4, wins: 3, points: 8, memberships: [membership("12", "20")] },
  { alias_external_id: "2", name: "Blake", skill_level: null, played: 0, wins: 0, points: 0, memberships: [membership("12", "20")] },
  { alias_external_id: "3", name: "Casey", skill_level: 5, played: 10, wins: 4, points: 12, memberships: [membership("13", "21")] }
];
function setup(body: unknown = { players, own_team_ids: ["12"] }, ok = true) {
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok, json: async () => body })));
  render(<MemoryRouter><PlayerDirectoryScreen /></MemoryRouter>);
  return userEvent.setup();
}
const names = () => screen.getAllByRole("rowheader").map(node => node.textContent);
test("default scope limits directory to connected teams and shows imported metrics", async () => {
  const user = setup();
  expect(await screen.findByText("2 of 2 players · 1 with imported results")).toBeVisible();
  expect(names()).toEqual(["Alex", "Blake"]);
  const row = within(screen.getByRole("rowheader", { name: "Alex" }).closest("tr")!);
  expect(row.getByText("75%")).toBeVisible();
  expect(row.getByText("2.00")).toBeVisible();
  expect(row.getByRole("link")).toHaveAttribute("href", "/players/1");
  await user.selectOptions(screen.getByLabelText("Player scope"), "all");
  expect(names()).toEqual(["Alex", "Blake", "Casey"]);
});
test("search, skill, session and team filters compose and clear", async () => {
  const user = setup();
  await screen.findByRole("heading", { name: "Player directory" });
  await user.selectOptions(screen.getByLabelText("Player scope"), "all");
  await user.selectOptions(screen.getByLabelText("Session"), "21");
  await user.selectOptions(screen.getByLabelText("Team"), "13");
  expect(names()).toEqual(["Casey"]);
  await user.type(screen.getByLabelText("Search name"), "alex");
  expect(screen.getByText("No players match these filters.")).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Clear filters" }));
  await user.selectOptions(screen.getByLabelText("Skill level (latest available)"), "unknown");
  expect(names()).toEqual(["Blake"]);
  await user.click(screen.getByRole("button", { name: "Clear filters" }));
  expect(names()).toEqual(["Alex", "Blake", "Casey"]);
});
test("sorting toggles direction and keeps missing win rates last", async () => {
  const user = setup();
  await screen.findByRole("heading", { name: "Player directory" });
  await user.selectOptions(screen.getByLabelText("Player scope"), "all");
  const win = screen.getByRole("button", { name: /Win %/ });
  await user.click(win);
  expect(names()).toEqual(["Alex", "Casey", "Blake"]);
  await user.click(win);
  expect(names()).toEqual(["Casey", "Alex", "Blake"]);
  await user.click(screen.getByRole("button", { name: /Played/ }));
  expect(names()).toEqual(["Casey", "Alex", "Blake"]);
  await user.click(screen.getByRole("button", { name: /PPM/ }));
  expect(names()).toEqual(["Alex", "Casey", "Blake"]);
});
test("pagination resets after filtering", async () => {
  const user = setup({ own_team_ids: ["12"], players: Array.from({ length: 26 }, (_, i) => ({ ...players[0], alias_external_id: String(i), name: "Player " + String(i + 1).padStart(2, "0") })) });
  expect(await screen.findByText("1–25 of 26")).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Next" }));
  expect(names()).toEqual(["Player 26"]);
  expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
  await user.click(screen.getByRole("button", { name: "Previous" }));
  expect(names()).toHaveLength(25);
  await user.click(screen.getByRole("button", { name: "Next" }));
  await user.type(screen.getByLabelText("Search name"), "Player 01");
  expect(names()).toEqual(["Player 01"]);
});
test("no connected teams offers guidance and all scope remains usable", async () => {
  const user = setup({ players, own_team_ids: [] });
  expect(await screen.findByText(/No connected teams yet/)).toBeVisible();
  await user.selectOptions(screen.getByLabelText("Player scope"), "all");
  expect(names()).toEqual(["Alex", "Blake", "Casey"]);
});
test("directory displays server error", async () => {
  setup({ error: "Directory unavailable" }, false);
  expect(await screen.findByRole("alert")).toHaveTextContent("Directory unavailable");
});

test("directory filters by the resolved roster skill rather than match history", async () => {
  const user = setup({ own_team_ids: ["12"], players: [{ ...players[0], skill_level: 5, skill_level_source: "roster" }] });
  await screen.findByRole("heading", { name: "Player directory" });
  expect(screen.getByTitle("Latest synchronized roster")).toHaveTextContent("5");
  await user.selectOptions(screen.getByLabelText("Skill level (latest available)"), "5");
  expect(names()).toEqual(["Alex"]);
});
