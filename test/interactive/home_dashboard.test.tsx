import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, test, vi } from "vitest";
import HomeDashboard from "../../app/javascript/apa/HomeDashboard.tsx";

const home = { external_id: "12", name: "Test Team" };
const away = { external_id: "13", name: "Other Team" };
const fixture = { external_id: "20", home, away, week: 2, starts_at: "2099-01-01", status: "SCHEDULED", venue: "Test Venue" };
const team = { ...home, in_latest_sync: true, players: [{ external_id: "1", alias_external_id: "101", name: "Alex", skill_level: 3 }], schedule: { matches: [fixture, { ...fixture, external_id: "19", starts_at: "2025-01-01", status: "COMPLETED", scored: true, scores: { home: 8, away: 5 } }] } };
const bye = { external_id: "14", name: "Bye Team", in_latest_sync: true, players: [], schedule: { matches: [{ ...fixture, external_id: "21", home: { external_id: "14" }, away: { name: "Bye" } }] } };
const snapshot = { teams: [team, bye, { external_id: "15", name: "Archived Team", in_latest_sync: false }], history_evidence: { group: { scores: [{ external_id: "50", team_external_id: "12", alias_external_id: "101", match_external_id: "19", won: true, points: 3 }] } }, synced_at: "2026-01-01" };
afterEach(() => sessionStorage.clear());
function setup(body: unknown = snapshot, captainTools = true, ok = true) {
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok, json: async () => body })));
  render(<MemoryRouter><HomeDashboard captainTools={captainTools} /></MemoryRouter>);
  return userEvent.setup();
}
test("captain dashboard links to upcoming match and lineup", async () => {
  setup();
  await screen.findByRole("heading", { name: "Test Team" });
  expect(screen.getByRole("heading", { name: "Other Team" })).toBeVisible();
  expect(screen.getByRole("link", { name: "Plan lineup" })).toHaveAttribute("href", "/lineups?team=12&match=20");
  expect(screen.getByRole("link", { name: "Match details" })).toHaveAttribute("href", "/matches/12/20");
  expect(screen.getByText("Week 2")).toBeVisible();
});
test("ordinary member sees match but not captain action", async () => {
  setup(snapshot, false);
  expect(await screen.findByRole("link", { name: "Match details" })).toBeVisible();
  expect(screen.queryByRole("link", { name: "Plan lineup" })).not.toBeInTheDocument();
});
test("switching teams shows bye and excludes archived teams", async () => {
  const user = setup();
  await screen.findByRole("heading", { name: "Test Team" });
  const select = screen.getByLabelText("Team", { selector: "#home-team" });
  expect(within(select).queryByRole("option", { name: "Archived Team" })).not.toBeInTheDocument();
  await user.selectOptions(select, "14");
  expect(screen.getByRole("heading", { name: "Bye week" })).toBeVisible();
  expect(screen.queryByRole("link", { name: "Plan lineup" })).not.toBeInTheDocument();
  expect(screen.getByText("No confirmed results yet.")).toBeVisible();
});
test("confirmed results and contributions link to supporting records", async () => {
  setup();
  await screen.findByRole("heading", { name: "Test Team" });
  expect(screen.getByText("W · 8–5")).toBeVisible();
  expect(screen.getByRole("link", { name: "Alex" })).toHaveAttribute("href", "/players/101");
  expect(screen.getByRole("link", { name: "Other Team" })).toHaveAttribute("href", "/matches/12/19");
});
test("missing current teams and missing schedule are explicit", async () => {
  setup({ teams: [{ ...team, schedule: undefined }] });
  expect(await screen.findByText("Schedule unavailable.")).toBeVisible();
});
test("empty dashboard links to team management", async () => {
  setup({ teams: [] });
  expect(await screen.findByRole("link", { name: "View teams" })).toHaveAttribute("href", "/team");
});
test("dashboard reports failed snapshot request", async () => {
  setup({}, true, false);
  expect(await screen.findByRole("alert")).toBeVisible();
});
