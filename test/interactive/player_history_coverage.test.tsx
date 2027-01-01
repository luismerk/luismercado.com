import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { expect, test } from "vitest";
import PlayerHistoryCoverageTable from "../../app/javascript/apa/PlayerHistoryCoverageTable.tsx";
import type { PlayerHistoryCoverage } from "../../app/javascript/types/apaSync.ts";

const known: PlayerHistoryCoverage = {
  alias_external_id: "3342008",
  name: "Known player",
  skill_level: 3,
  imported_matches: 11,
  current_skill_matches: 8,
  eligible_matches: 10,
  eligible_current_skill_matches: 7,
  earliest: "2026-02-10T00:00:00Z",
  latest: "2026-12-15T00:00:00Z",
  discovery_checked: true,
  pending_sessions: 0,
  missing_schedules: 2,
  pending_team_matches: 0,
  official_matches: null,
};

test("player coverage separates imported and eligible results and unknown official totals", async () => {
  render(
    <MemoryRouter>
      <PlayerHistoryCoverageTable players={[known]} />
    </MemoryRouter>,
  );
  await userEvent.setup().click(screen.getByText("Per-player historical coverage (1)"));
  const link = screen.getByRole("link", { name: "Known player" });
  expect(link).toHaveAttribute("href", "/players/3342008");
  expect(within(link.closest("tr")!).getAllByRole("cell").map((cell) => cell.textContent)).toEqual([
    "Known player", "3", "11", "8", "10", "7", "2026-02-10", "2026-12-15", "0", "2", "0", "Unavailable",
  ]);
});

test("missing discovery and unknown skill are not represented as verified zero counts", async () => {
  const unknown = {
    ...known,
    name: "New player",
    skill_level: null,
    imported_matches: 0,
    current_skill_matches: null,
    eligible_matches: 0,
    eligible_current_skill_matches: null,
    earliest: null,
    latest: null,
    discovery_checked: false,
    pending_sessions: null,
    missing_schedules: 0,
  };
  render(
    <MemoryRouter>
      <PlayerHistoryCoverageTable players={[unknown, { ...unknown, alias_external_id: "2", name: "Checked player", discovery_checked: true, official_matches: 0 }]} />
    </MemoryRouter>,
  );
  await userEvent.setup().click(screen.getByText("Per-player historical coverage (2)"));
  const row = screen.getByRole("link", { name: "New player" }).closest("tr")!;
  expect(within(row).getByText("Not checked")).toBeVisible();
  expect(within(row).getAllByText("—")).toHaveLength(5);
  const checked = screen.getByRole("link", { name: "Checked player" }).closest("tr")!;
  expect(within(checked).getByText("Unknown")).toBeVisible();
  expect(within(checked).queryByText("Unavailable")).not.toBeInTheDocument();
});
