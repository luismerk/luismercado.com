import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { expect, test } from "vitest";
import OpponentComparison from "../../app/javascript/apa/OpponentComparison.tsx";

const alice = { external_id: "11", alias_external_id: "101", name: "Alice", skill_level: 3 };
const bob = { external_id: "22", alias_external_id: "202", name: "Bob", skill_level: 4 };
const team = { external_id: "1", name: "Own", players: [alice], last_seen_at: "2026-12-01", player_statistics: { players: [{ name: "Alice", external_id: "11", matches_played: 4, matches_won: 3 }] }, opponent_rosters: { "2": { name: "Rival", players: [bob], player_statistics: [{ name: "Bob", external_id: "22", matches_played: 2, matches_won: 1 }] } } };
const match = { external_id: "99", home: { external_id: "1", name: "Own" }, away: { external_id: "2", name: "Rival" } };
const score = (id: string, extra = {}) => ({ external_id: "history:" + id, player_external_id: "11", alias_external_id: "101", skill_level: 3, opponent_skill_level: 4, won: true, match_external_id: id, match_position: 1, session_name: "Winter", team_name: "Own", opponent_team_name: "Rival", opponent_name: "Bob", starts_at: "2026-12-01", points: 2, opponent_points: 1, ...extra });
const history = { a: { status: "complete", scores: [score("a"), score("a-b", { player_external_id: "22", alias_external_id: "202", skill_level: 4, opponent_skill_level: 3, won: false, team_name: "Rival", opponent_name: "Alice" })] }, b: { status: "complete", scores: [score("b", { won: false, session_name: "Fall", starts_at: "2026-11-01" })] }, c: { status: "complete", scores: [score("c", { skill_level: 2, opponent_skill_level: 5, team_name: "Former", starts_at: "2026-10-01" })] } };
function setup(overrides = {}) {
  render(<MemoryRouter><OpponentComparison team={team} match={match} normalizedHistory={history} {...overrides} /></MemoryRouter>);
  return userEvent.setup();
}
const player = (name: string) => within(screen.getAllByRole("link", { name, exact: true }).find(link => link.closest("article"))!.closest("article")!);
const rosterRow = (name: string) => within(screen.getAllByRole("link", { name, exact: true }).find(link => link.closest("tr"))!.closest("tr")!);
const scope = (user: ReturnType<typeof userEvent.setup>, value: string) => user.selectOptions(screen.getByLabelText("Historical scope"), value);
const session = (user: ReturnType<typeof userEvent.setup>, value: string) => user.selectOptions(screen.getByLabelText("Session"), value);

test("roster displays official wins and percentage separately from evidence", () => {
  setup();
  expect(rosterRow("Alice").getByText("3/4")).toBeVisible();
  expect(rosterRow("Alice").getByText("75%")).toBeVisible();
  expect(player("Alice").getByText("50%")).toBeVisible();
});
test("invalid official counts are unknown rather than negative losses", () => {
  setup({ team: { ...team, player_statistics: { players: [{ external_id: "11", matches_played: 1, matches_won: 2 }] } } });
  expect(rosterRow("Alice").getAllByText("—")).toHaveLength(2);
});
test("zero official matches shows zero record but unknown percentage", () => {
  setup({ team: { ...team, player_statistics: { players: [{ external_id: "11", matches_played: 0, matches_won: 0 }] } } });
  expect(rosterRow("Alice").getByText("0/0")).toBeVisible();
  expect(rosterRow("Alice").getByText("—")).toBeVisible();
});
test("missing opponent roster links to synchronization", () => {
  setup({ team: { ...team, opponent_rosters: {} } });
  expect(screen.getByRole("link", { name: "Synchronize teams" })).toHaveAttribute("href", "/team");
});
test.each([["access_rejected","APA rejected access to this opponent roster."],["rate_limited","APA rate limited the opponent request."],["unsupported_response","APA returned an unsupported opponent roster response."],["unavailable","APA opponent retrieval was unavailable."],["roster_only","Opponent roster synchronized; statistics unavailable."]])("opponent sync status %s is explicit", (status, message) => {
  setup({ team: { ...team, opponent_rosters: { "2": { ...team.opponent_rosters["2"], sync_status: status } } } });
  expect(screen.getByText(message)).toBeVisible();
});
test("all skill levels includes earlier personal skill level", async () => {
  const user = setup();
  await scope(user, "all");
  expect(player("Alice").getByText("67%")).toBeVisible();
  expect(player("Alice").getByRole("button", { name: "View 3 contributing matches" })).toBeVisible();
});
test("roster team scope excludes former team results", async () => {
  const user = setup();
  await scope(user, "team");
  expect(player("Alice").getByRole("button", { name: "View 2 contributing matches" })).toBeVisible();
});
test("session filter isolates current skill wins", async () => {
  const user = setup();
  await session(user, "Winter");
  expect(player("Alice").getByText("100%")).toBeVisible();
  expect(player("Alice").getByRole("button", { name: "View 1 contributing matches" })).toBeVisible();
});
test("fall session displays loss tone", async () => {
  const user = setup();
  await session(user, "Fall");
  expect(player("Alice").getByText("0%")).toHaveAttribute("data-tone", "negative");
});
test("even evidence uses neutral tone", () => {
  setup();
  expect(player("Alice").getByText("50%")).toHaveAttribute("data-tone", "even");
});
test("empty skill cell opens explicit no-evidence audit", async () => {
  const user = setup();
  await user.click(player("Alice").getByText("SL 7", { exact: true }).closest("button")!);
  expect(screen.getByRole("heading", { name: "Alice · vs SL 7" })).toBeVisible();
  expect(screen.getByText("No imported matches contribute to this statistic.")).toBeVisible();
});
test("skill audit shows original source and result", async () => {
  const user = setup();
  await user.click(player("Alice").getByText("SL 4", { exact: true }).closest("button")!);
  expect(screen.getByRole("heading", { name: "Alice · vs SL 4" })).toBeVisible();
  expect(screen.getByRole("link", { name: "APA #a" })).toHaveAttribute("href", "https://league.poolplayers.com/Philadelphia/match/a");
  expect(screen.getByText("Win", { exact: true })).toBeVisible();
  expect(screen.getByText("Loss", { exact: true })).toBeVisible();
});
test("changing historical scope closes stale audit", async () => {
  const user = setup();
  await user.click(player("Alice").getByRole("button", { name: "View 2 contributing matches" }));
  await scope(user, "all");
  expect(screen.queryByRole("button", { name: "Close details" })).not.toBeInTheDocument();
});
test("changing session closes stale audit", async () => {
  const user = setup();
  await user.click(player("Alice").getByRole("button", { name: "View 2 contributing matches" }));
  await session(user, "Winter");
  expect(screen.queryByRole("button", { name: "Close details" })).not.toBeInTheDocument();
});
test("audit can be explicitly closed", async () => {
  const user = setup();
  await user.click(player("Alice").getByRole("button", { name: "View 2 contributing matches" }));
  await user.click(screen.getByRole("button", { name: "Close details" }));
  expect(screen.queryByRole("heading", { name: "Alice · All contributing matches" })).not.toBeInTheDocument();
});
test("empty history distinguishes missing evidence from losses", () => {
  setup({ normalizedHistory: {} });
  expect(screen.getByText(/No finalized team match retrieval recorded yet/)).toBeVisible();
  expect(player("Alice").getByText(/No matching results/)).toBeVisible();
  expect(player("Alice").getByRole("button", { name: "View 0 contributing matches" })).toBeVisible();
});
