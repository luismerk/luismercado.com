import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { expect, test } from "vitest";
import { isByeMatch } from "../../app/javascript/apa/byeMatch";
import { TeamLineups } from "../../app/javascript/apa/LineupsScreen.tsx";

function setup() {
  const team = { external_id: "12", name: "Own", players: Array.from({ length: 6 }, (_, i) => ({ name: "Player " + (i + 1), skill_level: 3, external_id: String(i + 1) })) };
  render(<MemoryRouter><TeamLineups team={team} match={undefined} teams={[team]} normalizedHistory={{}} /></MemoryRouter>);
  return userEvent.setup();
}

test("availability recomputes legal combinations and restores them", async () => {
  const user = setup();
  const available = screen.getAllByRole("checkbox", { name: "Available" });
  expect(screen.getByText(/6 eligible · 6 legal lineups/)).toBeInTheDocument();
  await user.click(available[0]);
  expect(screen.getByText(/5 eligible · 1 legal lineups/)).toBeInTheDocument();
  await user.click(available[1]);
  expect(screen.getByText(/4 eligible · 0 legal lineups/)).toBeInTheDocument();
  await user.click(available[0]);
  expect(screen.getByText(/5 eligible · 1 legal lineups/)).toBeInTheDocument();
});

test("expands and collapses ranked lineup results", async () => {
  const user = setup();
  await user.click(screen.getByRole("button", { name: "Continue to matchup strategy" }));
  await user.click(screen.getByRole("button", { name: "Show all 6 lineups" }));
  expect(screen.getByRole("button", { name: "Show top 5" })).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Show top 5" }));
  expect(screen.getByRole("button", { name: "Show all 6 lineups" })).toBeInTheDocument();
});

test("explicit byes are distinct from unknown opponents", () => {
  const match = { external_id: "1", home: { external_id: "12", name: "Own" } };
  expect(isByeMatch({ ...match, away: { external_id: "13", name: " BYE " } })).toBe(true);
  expect(isByeMatch({ ...match, away: { external_id: "13", name: null } })).toBe(false);
});
