import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { expect, test, vi } from "vitest";
import HistoryTeamDirectory from "../../app/javascript/apa/HistoryTeamDirectory.tsx";
import TeamHistoryScreen from "../../app/javascript/apa/TeamHistoryScreen.tsx";

const base = { session_completed: true, in_my_divisions: true, session_external_id: "20", session_name: "Fall", session_year: 2025, schedule_imported: true };
const teams = [
  { ...base, external_id: "1", name: "Alpha" },
  { ...base, external_id: "2", name: "Beta", session_external_id: "21", session_name: "Spring", session_year: 2026, schedule_imported: false },
  { ...base, external_id: "3", name: "Gamma", in_my_divisions: false },
  { ...base, external_id: "4", name: "Current Team", session_completed: false }
];
function setup({ rows = teams, Component = HistoryTeamDirectory, ok = true, archive = [] }: {rows?: typeof teams; Component?: React.ComponentType; ok?: boolean; archive?: unknown[]} = {}) {
  vi.stubGlobal("fetch", vi.fn(async (path: string) => ({ ok, json: async () => ok ? { teams: path === "/api/team-history" ? archive : rows } : { error: "History unavailable" } })));
  render(<MemoryRouter><Component /></MemoryRouter>);
  return userEvent.setup();
}
const names = () => screen.getAllByRole("rowheader").map(node => node.textContent);
test("completed history defaults to verified divisions and never shows active sessions", async () => {
  const user = setup();
  expect(await screen.findByText("2 of 2 teams")).toBeVisible();
  expect(names()).toEqual(["Beta", "Alpha"]);
  expect(screen.getByRole("link", { name: "View available history" })).toHaveAttribute("href", "/history/teams/2");
  await user.selectOptions(screen.getByLabelText("Team scope"), "all");
  expect(names()).toEqual(["Beta", "Alpha", "Gamma"]);
  expect(screen.queryByText("Current Team")).not.toBeInTheDocument();
});
test("session and name filters compose and reset", async () => {
  const user = setup();
  await screen.findByText("2 of 2 teams");
  await user.selectOptions(screen.getByLabelText("Session"), "20");
  expect(names()).toEqual(["Alpha"]);
  await user.type(screen.getByLabelText("Team name"), "beta");
  expect(screen.getByText(/No completed sessions match/)).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Clear filters" }));
  expect(names()).toEqual(["Beta", "Alpha"]);
});
test("sorting by team and session toggles direction", async () => {
  const user = setup();
  await screen.findByText("2 of 2 teams");
  await user.click(screen.getByRole("button", { name: /Team/ }));
  expect(names()).toEqual(["Alpha", "Beta"]);
  await user.click(screen.getByRole("button", { name: /Team/ }));
  expect(names()).toEqual(["Beta", "Alpha"]);
  await user.click(screen.getByRole("button", { name: /Session/ }));
  await user.click(screen.getByRole("button", { name: /Session/ }));
  expect(names()).toEqual(["Alpha", "Beta"]);
});
test("pagination returns to first page when filtering", async () => {
  const user = setup({ rows: Array.from({ length: 26 }, (_, i) => ({ ...base, external_id: String(i), name: "Team " + String(i + 1).padStart(2, "0") })) });
  expect(await screen.findByText("1–25 of 26")).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Next" }));
  expect(names()).toEqual(["Team 26"]);
  await user.click(screen.getByRole("button", { name: "Previous" }));
  expect(names()).toHaveLength(25);
  await user.click(screen.getByRole("button", { name: "Next" }));
  await user.type(screen.getByLabelText("Team name"), "Team 01");
  expect(names()).toEqual(["Team 01"]);
});
test("directory displays API failure", async () => {
  setup({ ok: false });
  expect(await screen.findByRole("alert")).toHaveTextContent("History unavailable");
});
test("archived manual summaries can be expanded and filtered separately", async () => {
  const user = setup({ Component: TeamHistoryScreen, archive: [{ id: 1, name: "Legacy One", sessions: [{ id: 1, season: "fall", year: 2024, session_points: 80, win_rate: 75, division_rank: 1 }] }, { id: 2, name: "Legacy Two", sessions: [] }] });
  await screen.findByText("2 of 2 teams");
  await user.click(screen.getByText("Archived manual session summaries"));
  const select = await screen.findByLabelText("Show team");
  expect(screen.getByText("75%")).toBeVisible();
  await user.selectOptions(select, "2");
  expect(screen.getByText("No team session results recorded yet.")).toBeVisible();
  expect(screen.queryByRole("heading", { name: "Legacy One" })).not.toBeInTheDocument();
  expect(within(screen.getByRole("heading", { name: "Completed session history" }).closest("section")!).getByRole("link", { name: "Alpha" })).toBeVisible();
});
