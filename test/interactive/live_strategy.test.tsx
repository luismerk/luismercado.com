import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import LiveMatchStrategy from "../../app/javascript/apa/LiveMatchStrategy.tsx";

const players = Array.from({ length: 5 }, (_, i) => ({ id: String(i + 1), name: "Player " + (i + 1), skill_level: 3 }));
const opponents = Array.from({ length: 5 }, (_, i) => ({
  id: String(i + 11),
  name: "Opponent " + (i + 1),
  skill_level: 3,
}));
function setup(overrides = {}) {
  render(
    <LiveMatchStrategy
      players={players}
      opponents={opponents}
      unavailable={[]}
      required={[]}
      predictions={new Map()}
      {...overrides}
    />,
  );
  return userEvent.setup();
}
const opponentSelect = () => screen.getByLabelText("Opponent put-up");
async function record(user: ReturnType<typeof userEvent.setup>, id: string, score: string) {
  await user.selectOptions(opponentSelect(), id);
  await user.click(screen.getAllByRole("radio")[0]);
  await user.selectOptions(screen.getByLabelText("Actual match points"), score);
  await user.click(screen.getByRole("button", { name: "Record completed match" }));
}

test("recording and undoing a match updates points, skill and remaining opponents", async () => {
  const user = setup();
  expect(screen.getByText("0/5", { exact: true })).toBeVisible();
  await record(user, "11", "3:0");
  expect(screen.getByText("1/5", { exact: true })).toBeVisible();
  expect(screen.getByText("3/23", { exact: true })).toBeVisible();
  expect(screen.getByText("3 – 0", { exact: true })).toBeVisible();
  expect(within(opponentSelect()).queryByRole("option", { name: /Opponent 1 ·/ })).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Undo last result" }));
  expect(screen.getByText("0/5", { exact: true })).toBeVisible();
  expect(within(opponentSelect()).getByRole("option", { name: /Opponent 1 ·/ })).toBeInTheDocument();
});

test("switching put-up direction clears stale matchup selections", async () => {
  const user = setup();
  await user.selectOptions(opponentSelect(), "11");
  await user.click(screen.getAllByRole("radio")[0]);
  expect(screen.getByRole("button", { name: "Record completed match" })).toBeVisible();
  await user.selectOptions(screen.getByLabelText("Who puts up first?"), "ours");
  expect(screen.getByRole("heading", { name: "Recommended first put-up" })).toBeVisible();
  expect(screen.getByLabelText("Actual opponent counter")).toHaveValue("");
  expect(screen.queryByRole("button", { name: "Record completed match" })).not.toBeInTheDocument();
});

test("unavailable roster cannot offer illegal responses", async () => {
  const user = setup({ unavailable: ["1"] });
  expect(screen.getByText("No legal full matchup remains under current roster constraints.")).toBeVisible();
  await user.selectOptions(opponentSelect(), "11");
  expect(
    screen.getByText("No legal full lineup remains under current availability and must-play settings."),
  ).toBeVisible();
  expect(screen.queryByRole("radio")).not.toBeInTheDocument();
});

test("five completed matches end the simulation and undo reopens it", async () => {
  const user = setup();
  for (const other of opponents) await record(user, other.id, "2:1");
  expect(screen.getByText("5/5", { exact: true })).toBeVisible();
  expect(screen.getByText("15/23", { exact: true })).toBeVisible();
  expect(screen.getByText("10 – 5", { exact: true })).toBeVisible();
  expect(screen.getByRole("heading", { name: "Final result" })).toBeVisible();
  expect(screen.queryByText("Projected final")).not.toBeInTheDocument();
  expect(screen.queryByText("Best-case projection")).not.toBeInTheDocument();
  expect(screen.queryByLabelText("Opponent put-up")).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Undo last result" }));
  expect(screen.getByText("4/5", { exact: true })).toBeVisible();
  expect(screen.getByLabelText("Opponent put-up")).toBeVisible();
});

test("our first put-up fixes the player before choosing a legal counter", async () => {
  const user = setup();
  await user.selectOptions(screen.getByLabelText("Who puts up first?"), "ours");
  const counter = screen.getByLabelText("Actual opponent counter");
  expect(counter).toBeDisabled();
  await user.click(screen.getByRole("button", { name: "Put up Player 2" }));
  expect(counter).toBeEnabled();
  await user.selectOptions(counter, "11");
  expect(screen.getByRole("heading", { name: "Selected matchup · projected final score" })).toBeVisible();
  expect(screen.queryByRole("radio")).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Record completed match" }));
  expect(screen.getByText("1/5", { exact: true })).toBeVisible();
  expect(screen.queryByRole("button", { name: "Put up Player 2" })).not.toBeInTheDocument();
  expect(counter).toBeDisabled();
  await user.click(screen.getByRole("button", { name: "Undo last result" }));
  expect(screen.getByRole("button", { name: "Put up Player 2" })).toBeVisible();
});
test("changing our selected put-up clears the previously chosen counter", async () => {
  const user = setup();
  await user.selectOptions(screen.getByLabelText("Who puts up first?"), "ours");
  await user.click(screen.getByRole("button", { name: "Put up Player 1" }));
  await user.selectOptions(screen.getByLabelText("Actual opponent counter"), "11");
  await user.click(screen.getByRole("button", { name: "Put up Player 2" }));
  expect(screen.getByLabelText("Actual opponent counter")).toHaveValue("");
  expect(screen.queryByRole("button", { name: "Record completed match" })).not.toBeInTheDocument();
});
