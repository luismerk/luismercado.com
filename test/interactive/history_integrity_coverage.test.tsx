import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { expect, test, vi } from "vitest";
import HistoryIntegrityPanel from "../../app/javascript/apa/HistoryIntegrityPanel.tsx";
import DataCoverage from "../../app/javascript/apa/DataCoverage.tsx";

const audit = { players: 12, team_matches: 8, individual_matches: 25, valid_matches: 24, invalid_matches: 1, invalid_scores: 1, invalid_skills: 0, invalid_positions: 0, identity_conflicts: 0, missing_dates: 0, imported_team_matches: 6, partial_imports: 1,
  completeness: { counts: { complete: 5, partial: 1, bye: 1, future: 0, failed: 1, awaiting_import: 0, past_unscored: 0, unknown_date: 0 }, failures: { rejected: 1 }, partial_matches: [{ id: 42, home: "Own", away: "Rival", missing_positions: [4, 5] }] },
  reconciliation: { counts: { matching: 1, partial_matching: 1, missing_team_score: 0, individual_exceeds: 0, team_exceeds: 5, mixed_difference: 0 }, bonus_counts: { exact: 1, bonus_consistent: 4, partial_plausible: 1, unresolved: 0, missing_team_score: 0 }, difference_distribution: [{ scope: "complete", home: 2, away: 2, count: 4 }], discrepancy_count: 1, discrepancies: [{ id: 42, home: "Own", away: "Rival", stored: [null, 7], individual: [4, 5], bonus_status: "partial_plausible", missing_positions: [4, 5] }] } };
const response = (body: unknown, ok = true) => ({ ok, json: async () => body });
const run = () => screen.getByRole("button", { name: "Run data integrity audit" });
async function setupAudit(data: unknown = audit) {
  const fetch = vi.fn().mockResolvedValue(response(data));
  vi.stubGlobal("fetch", fetch);
  render(<HistoryIntegrityPanel />);
  const user = userEvent.setup();
  await user.click(run());
  await screen.findByText("Stored players");
  return { user, fetch };
}
const row = (label: string) => screen.getByText(label, { exact: true }).closest("tr")!;
async function expand(user: ReturnType<typeof userEvent.setup>, label: string) {
  const summary = screen.getByText(label, { exact: true });
  await user.click(summary);
  expect(summary.closest("details")!).toHaveAttribute("open");
  return within(summary.closest("details")!);
}

test("audit is read-only and requires explicit activation", async () => {
  const fetch = vi.fn().mockResolvedValue(response(audit));
  vi.stubGlobal("fetch", fetch);
  render(<HistoryIntegrityPanel />);
  expect(fetch).not.toHaveBeenCalled();
  await userEvent.setup().click(run());
  await screen.findByText("Stored players");
  expect(fetch).toHaveBeenCalledExactlyOnceWith("/api/history-integrity", { credentials: "same-origin", cache: "no-store", headers: { Accept: "application/json" } });
});

test.each([["Stored players","12"],["Passed row checks","24"],["Failed row checks","1"],["Invalid scores","1"],["Imported with other than five results","1"]])("audit displays %s count", async (label, value) => {
  await setupAudit();
  expect(within(row(label)).getByRole("cell", { name: value })).toBeVisible();
});

test("completeness distinguishes complete and partial imports", async () => {
  await setupAudit();
  expect(within(row("Imported: all five positions")).getByRole("cell", { name: "5" })).toBeVisible();
  expect(within(row("Imported: incomplete positions")).getByRole("cell", { name: "1" })).toBeVisible();
});

test("failure reasons expand with provider reason counts", async () => {
  const { user } = await setupAudit();
  const panel = await expand(user, "Failure reasons");
  expect(panel.getByText("rejected: 1")).toBeVisible();
});

test("partial import details identify missing positions", async () => {
  const { user } = await setupAudit();
  const panel = await expand(user, "Partial imports (up to 100)");
  expect(panel.getByText("Own vs Rival (42)")).toBeVisible();
  expect(panel.getByText("4, 5")).toBeVisible();
});

test("raw reconciliation exposes differences separately", async () => {
  const { user } = await setupAudit();
  const panel = await expand(user, "Raw score reconciliation");
  expect(within(panel.getByText("Team totals exceed individual totals").closest("tr")!).getByRole("cell", { name: "5" })).toBeVisible();
});

test("bonus-aware totals combine exact and bonus-consistent matches", async () => {
  await setupAudit();
  expect(screen.getByText("Complete and reconciled: 5 · Plausible partial: 1")).toBeVisible();
});

test("difference distribution shows both team differences", async () => {
  const { user } = await setupAudit();
  const panel = await expand(user, "Score difference distribution");
  expect(within(panel.getByText("complete").closest("tr")!).getAllByRole("cell").map(cell => cell.textContent)).toEqual(["complete","2","2","4"]);
});

test("discrepancy details preserve missing totals and bonus assessment", async () => {
  const { user } = await setupAudit();
  const panel = await expand(user, "Discrepancies (1; up to 100 shown)");
  expect(panel.getByText("—–7")).toBeVisible();
  expect(panel.getByText("4–5")).toBeVisible();
  expect(panel.getByText("partial plausible")).toBeVisible();
});

test("audit tolerates absent optional completeness and reconciliation", async () => {
  await setupAudit({ players: 0 });
  expect(screen.queryByRole("heading", { name: "Import completeness" })).not.toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: "Team score reconciliation" })).not.toBeInTheDocument();
});

test("failed audit can be retried successfully", async () => {
  const fetch = vi.fn().mockResolvedValueOnce(response({ error: "Audit unavailable" }, false)).mockResolvedValueOnce(response(audit));
  vi.stubGlobal("fetch", fetch);
  render(<HistoryIntegrityPanel />);
  const user = userEvent.setup();
  await user.click(run());
  expect(await screen.findByRole("alert")).toHaveTextContent("Audit unavailable");
  await user.click(run());
  await screen.findByText("Stored players");
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("pending audit disables repeat requests", async () => {
  let resolve!: (value: unknown) => void;
  const fetch = vi.fn().mockImplementation(() => new Promise(r => { resolve = r; }));
  vi.stubGlobal("fetch", fetch);
  render(<HistoryIntegrityPanel />);
  await userEvent.setup().click(run());
  expect(screen.getByRole("button", { name: "Auditing…" })).toBeDisabled();
  resolve(response(audit));
  await screen.findByText("Stored players");
  expect(run()).toBeEnabled();
});

const coverage = { ready: 1, total: 3, missing: [{ name: "Rival", ready: false }, { name: "Rival", ready: false }] };
const snapshot = { sync_available: true, teams: [{ external_id: "1", name: "Own", in_latest_sync: true, players: [{ name: "Known", alias_external_id: "1" }, { name: "Unknown", alias_external_id: "2" }, { name: "Unlinked", external_id: "3" }], opponent_rosters: { "4": { players: [{ name: "Known", alias_external_id: "1" }] } } }], history_evidence: { one: { scores: [{ external_id: "1", alias_external_id: "1" }] } }, data_coverage: { bye_matches: 0, imported_matches: 3, eligible_matches: 5, missing_schedules: [{ id: "1", name: "Own", session: "Winter" }], partial_matches: 0, pending_matches: 0, unresolved_matches: [], sessions: [{ id: "1", name: "Complete session", imported: 3, eligible: 3, failed: 0 }, { id: "2", name: "Gap session", imported: 0, eligible: 2, failed: 1 }] } };
function setupCoverage(overrides = {}) {
  render(<MemoryRouter><DataCoverage snapshot={snapshot} coverage={coverage} syncing={false} onTeams={vi.fn()} onHistory={vi.fn()} onRetry={vi.fn()} onMatch={vi.fn()} onPartial={vi.fn()} {...overrides} /></MemoryRouter>);
  return userEvent.setup();
}

test("coverage deduplicates roster players and missing opponent names", () => {
  setupCoverage();
  expect(screen.getByText("Roster players with history").parentElement).toHaveTextContent("1/3");
  expect(screen.getByText("Rival", { exact: true })).toBeVisible();
});

test("missing player identities are distinguished from linked profiles", async () => {
  const user = setupCoverage();
  const panel = await expand(user, "Roster players without imported results (2)");
  expect(panel.getByRole("link", { name: "Unknown" })).toHaveAttribute("href", "/players/2");
  expect(panel.getByText("Unlinked · identity unavailable")).toBeVisible();
});

test("session gap toggle includes complete sessions on demand", async () => {
  const user = setupCoverage();
  const panel = await expand(user, "Session score coverage");
  expect(panel.queryByText("Complete session")).not.toBeInTheDocument();
  expect(panel.getByText("Gap session")).toBeVisible();
  await user.click(panel.getByRole("checkbox", { name: "Only sessions with score gaps" }));
  expect(panel.getByText("Complete session")).toBeVisible();
});

test("read-only coverage hides synchronization actions", () => {
  setupCoverage({ snapshot: { ...snapshot, sync_available: false } });
  expect(screen.queryByRole("button", { name: "Fill roster gaps" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Retry unresolved scores" })).not.toBeInTheDocument();
});
