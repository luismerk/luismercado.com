import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { expect, test } from "vitest";
import MatchupMatrix from "../../app/javascript/apa/MatchupMatrix.tsx";

const players = [{ id: "1", external_id: "1", name: "Player One", skill_level: 3 }];
const opponents = [
  { external_id: "2", name: "Opponent One", skill_level: 4 },
  { external_id: "3", name: "Opponent Two", skill_level: 3 },
];
function setup(roster: import("../../app/javascript/types/apa.ts").RosterPlayer[] = opponents) {
  const team = { external_id: "12", name: "Own team", players, opponent_rosters: { "13": { players: roster } } };
  const match = {
    external_id: "match",
    home: { external_id: "12", name: "Own team" },
    away: { external_id: "13", name: "Opponent team" },
  };
  render(
    <MemoryRouter>
      <MatchupMatrix team={team} match={match} teams={[team]} normalizedHistory={{}} players={players} />
    </MemoryRouter>,
  );
  return userEvent.setup();
}

test("switches projection metric without inventing missing evidence", async () => {
  const user = setup();
  const points = screen.getByRole("button", { name: "Points" });
  const win = screen.getByRole("button", { name: "Win %" });
  expect(points).toHaveAttribute("aria-pressed", "true");
  await user.click(win);
  expect(win).toHaveAttribute("aria-pressed", "true");
  expect(points).toHaveAttribute("aria-pressed", "false");
  expect(
    screen.getByRole("button", { name: "Player One versus Opponent One: No evidence, 0 matches" }),
  ).toHaveAttribute("data-tone", "unknown");
  await user.click(points);
  expect(points).toHaveAttribute("aria-pressed", "true");
});

test("opens, switches and closes matchup evidence details", async () => {
  const user = setup();
  await user.click(screen.getByRole("button", { name: /Player One versus Opponent One:/ }));
  expect(screen.getByRole("heading", { name: "Player One vs Opponent One" })).toBeVisible();
  expect(screen.getByText(/0 observations/)).toBeVisible();
  expect(screen.getByText(/Most likely score: No evidence/)).toBeVisible();
  await user.click(screen.getByRole("button", { name: /Player One versus Opponent Two:/ }));
  expect(screen.getByRole("heading", { name: "Player One vs Opponent Two" })).toBeVisible();
  expect(screen.queryByRole("heading", { name: "Player One vs Opponent One" })).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Close details" }));
  expect(screen.queryByRole("heading", { name: "Player One vs Opponent Two" })).not.toBeInTheDocument();
});

test("unidentified opponents cannot open evidence details", () => {
  setup([{ name: "Unknown Opponent", skill_level: 3 }]);
  expect(screen.getByRole("button", { name: /Player One versus Unknown Opponent:/ })).toBeDisabled();
});

test("missing opponent roster offers synchronization navigation", () => {
  setup([]);
  expect(screen.getByRole("link", { name: "Synchronize teams" })).toHaveAttribute("href", "/team");
  expect(screen.queryByRole("table")).not.toBeInTheDocument();
});
