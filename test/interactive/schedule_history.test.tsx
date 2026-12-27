import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, test, vi } from "vitest";
import ScheduleScreen, { NextMatch } from "../../app/javascript/apa/ScheduleScreen.tsx";

const home = { external_id: "12", name: "Our Team" };
const other = (id: string, name: string) => ({ external_id: id, name });
const past = (id: string, name: string, scores: {home?:number;away?:number}, reversed = false) => ({ external_id: id, home: reversed ? other(id, name) : home, away: reversed ? home : other(id, name), starts_at: "2020-01-01T12:00:00Z", status: "COMPLETED", scored: true, scores });
const future = { external_id: "30", home, away: other("30", "Future Opponent"), starts_at: "2099-01-01T12:00:00Z", status: "SCHEDULED", venue: "Test Venue", week: 4 };
const teams = [{ ...home, in_latest_sync: true, schedule: { synced_at: "2026-01-01", matches: [past("20", "Won Opponent", { home: 8, away: 5 }), past("21", "Lost Opponent", { home: 8, away: 5 }, true), past("22", "Tied Opponent", { home: 6, away: 6 }), past("23", "Unconfirmed Opponent", {}), future] } }, { external_id: "13", name: "Second Team", in_latest_sync: false }];
const history = [{ external_id: "40", name: "Historical Team", session_name: "Fall", session_year: 2020 }];
const profile = { session_name: "Fall", schedule_imported: true, matches: [{ external_id: "41", opponent_name: "Historical Win", points: 8, opponent_points: 5 }, { external_id: "42", opponent_name: "Historical Future", starts_at: "2099-01-01T12:00:00Z" }] };
afterEach(() => sessionStorage.clear());
function setup(Component: React.ComponentType = ScheduleScreen, fail = false) {
  vi.stubGlobal("fetch", vi.fn(async (path: string) => ({ ok: !(fail && path === "/api/league-snapshot"), json: async () => path === "/api/history-teams" ? { teams: history } : path === "/api/history-teams/40" ? profile : { teams } })));
  render(<MemoryRouter><Component /></MemoryRouter>);
  return userEvent.setup();
}

test("schedule displays confirmed wins, losses and ties from team perspective", async () => {
  setup();
  expect(await screen.findByText("1W · 1L · 1T")).toBeVisible();
  expect(screen.getByLabelText("Win, 8 to 5")).toBeVisible();
  expect(screen.getByLabelText("Loss, 5 to 8")).toBeVisible();
  expect(screen.getByLabelText("Tie, 6 to 6")).toBeVisible();
  expect(screen.getByRole("link", { name: "Future Opponent" })).toHaveAttribute("href", "/matches/12/30");
});

test("changing current team persists selection and handles missing schedule", async () => {
  const user = setup();
  await screen.findByText("1W · 1L · 1T");
  await user.selectOptions(screen.getByLabelText("Team", { selector: "#schedule-team" }), "13");
  expect(screen.getByText("Schedule unavailable.")).toBeVisible();
  expect(sessionStorage.getItem("apa.selectedTeam")).toBe("13");
  expect(screen.queryByRole("link", { name: "Future Opponent" })).not.toBeInTheDocument();
});

test("next match displays upcoming fixture and recent confirmed results", async () => {
  setup(NextMatch);
  expect(await screen.findByRole("heading", { name: "Future Opponent" })).toBeVisible();
  expect(screen.getByText("Week 4")).toBeVisible();
  expect(screen.getByText("Test Venue · SCHEDULED")).toBeVisible();
  expect(screen.getByText("Won Opponent")).toBeVisible();
  expect(screen.queryByText("Unconfirmed Opponent")).not.toBeInTheDocument();
});

test("schedule request failure displays an error", async () => {
  setup(ScheduleScreen, true);
  expect(await screen.findByRole("alert")).toHaveTextContent("Unable to load your schedule.");
});

test("historical session selection and filters separate scored and upcoming matches", async () => {
  const user = setup();
  await screen.findByRole("option", { name: "Historical Team" });
  const section = within(screen.getByRole("heading", { name: "Previous sessions" }).closest("section")!);
  await user.selectOptions(section.getByLabelText("Team"), "Historical Team");
  await user.selectOptions(section.getByLabelText("Session"), "40");
  expect(await section.findByRole("link", { name: "Historical Win" })).toBeVisible();
  await user.selectOptions(section.getByLabelText("Matches"), "completed");
  expect(section.queryByRole("link", { name: "Historical Future" })).not.toBeInTheDocument();
  await user.selectOptions(section.getByLabelText("Matches"), "upcoming");
  expect(section.getByRole("link", { name: "Historical Future" })).toBeVisible();
  expect(section.queryByRole("link", { name: "Historical Win" })).not.toBeInTheDocument();
  await user.selectOptions(section.getByLabelText("Team"), "");
  expect(section.getByLabelText("Session")).toHaveValue("");
  expect(section.queryByRole("table")).not.toBeInTheDocument();
});
