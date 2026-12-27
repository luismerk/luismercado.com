import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { expect, test, vi } from "vitest";
import HistoryTeamProfileScreen from "../../app/javascript/apa/HistoryTeamProfileScreen.tsx";

const base = { opponent_external_id: "13", opponent_name: "Other Team", starts_at: "2025-01-01", home: true };
const profile = { name: "Historical Team", external_id: "12", session_name: "Fall", session_year: 2025, schedule_imported: true,
  matches: [
    { ...base, external_id: "20", week: 1, points: 8, opponent_points: 5, individual_scores_imported: true },
    { ...base, external_id: "21", week: 2, points: 4, opponent_points: 9, home: false },
    { ...base, external_id: "22", week: 3, points: 6, opponent_points: 6 },
    { ...base, external_id: "23", week: 4, points: null, opponent_points: null }
  ],
  players: [{ alias_external_id: "1", name: "Alex", played: 2, wins: 1, points: 4 }, { alias_external_id: "2", name: "Blake", played: 0, wins: 0, points: 0 }]
};
function setup(body: unknown = profile, ok = true) {
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok, json: async () => body })));
  render(<MemoryRouter initialEntries={["/history/teams/12"]}><Routes><Route path="/history/teams/:teamId" element={<HistoryTeamProfileScreen />} /></Routes></MemoryRouter>);
  return userEvent.setup();
}
const section = (name: string) => within(screen.getByRole("heading", { name }).closest("section")!);
test("historical performance excludes unscored fixtures and separates home and away", async () => {
  setup();
  expect(await screen.findByRole("heading", { name: "Historical Team" })).toBeVisible();
  const performance = section("Session performance");
  expect(performance.getByText("1–1–1")).toBeVisible();
  expect(performance.getByText("3 / 4")).toBeVisible();
  expect(performance.getByText("33.3%")).toBeVisible();
  expect(performance.getByLabelText("Win")).toBeVisible();
  expect(performance.getByLabelText("Loss")).toBeVisible();
  expect(performance.getByLabelText("Tie")).toBeVisible();
  expect(within(performance.getByRole("rowheader", { name: "Home" }).closest("tr")!).getByText("1–0–1")).toBeVisible();
  expect(within(performance.getByRole("rowheader", { name: "Away" }).closest("tr")!).getByText("0–1–0")).toBeVisible();
});
test("coverage and head-to-head details expose imported evidence", async () => {
  const user = setup();
  await screen.findByRole("heading", { name: "Historical Team" });
  await user.click(screen.getByText("Result coverage"));
  expect(screen.getByText(/1 fixtures with imported individual results/)).toBeVisible();
  await user.click(screen.getByText("Head-to-head team records"));
  const row = within(screen.getByText("Head-to-head team records").closest("details")!).getByRole("rowheader", { name: "Other Team" }).closest("tr")!;
  expect(within(row).getByText("18")).toBeVisible();
  expect(within(row).getByRole("link")).toHaveAttribute("href", "/history/teams/13");
});
test("roster and match history link to evidence and distinguish unknown results", async () => {
  setup();
  await screen.findByRole("heading", { name: "Historical Team" });
  const roster = section("Historical roster and contributions");
  expect(roster.getByText("50%")).toBeVisible();
  expect(roster.getByText("2.00")).toBeVisible();
  expect(roster.getByRole("link", { name: "Alex" })).toHaveAttribute("href", "/players/1");
  const history = section("Match history");
  expect(history.getByText("Unknown")).toBeVisible();
  expect(history.getByRole("link", { name: "View match" })).toHaveAttribute("href", "/matches/12/23");
  expect(history.getByRole("link", { name: "Imported" })).toHaveAttribute("href", "https://league.poolplayers.com/Philadelphia/match/20");
});
test("empty historical profile displays missing evidence explicitly", async () => {
  setup({ ...profile, matches: [], players: [], schedule_imported: false });
  expect(await screen.findByText("No recorded scores available.")).toBeVisible();
  expect(screen.getByText("No imported roster.")).toBeVisible();
});
test("failed profile request links back to history", async () => {
  setup({ error: "Team unavailable" }, false);
  expect(await screen.findByRole("alert")).toHaveTextContent("Team unavailable");
  expect(screen.getByRole("link", { name: "Back to history" })).toHaveAttribute("href", "/history");
});
