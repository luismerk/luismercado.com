import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { MatchForm } from "../../app/javascript/apa/PracticeScreen.tsx";
import { base, active, completed, game, button, detail } from "./practice_detail_fixture.tsx";
test.each([
  ["Alex made the 8-ball", "eight_made"],
  ["Merk made the 8 in the wrong pocket", "eight_wrong_pocket"],
  ["Merk accidentally made the 8-ball early", "eight_early"],
  ["Alex made the 8 on the break ★", "eight_on_break"],
  ["Other / unspecified", null]
])("records opponent victory via %s", async (label, reason) => {
  const { user, mutate, match } = detail(active);
  await user.click(button("Alex won game"));
  await user.click(button(label));
  expect(mutate).toHaveBeenCalledExactlyOnceWith(match, "win", { winner: "opponent", finish_reason: reason });
});

test("cancels an untouched rack", async () => {
  const { user, mutate, match } = detail(active);
  await user.click(button("Cancel game start"));
  expect(mutate).toHaveBeenCalledExactlyOnceWith(match, "cancel_game", {});
});

test("prevents cancelling a rack with recorded innings", () => {
  detail({ ...active, innings: 1 });
  expect(screen.queryByRole("button", { name: "Cancel game start" })).not.toBeInTheDocument();
  expect(button("Change players")).toBeDisabled();
});

test("corrects innings in both directions", async () => {
  const { user, mutate, match } = detail({ ...active, innings: 2 });
  await user.click(button("Subtract Innings"));
  await user.click(button("Add Innings"));
  expect(mutate.mock.calls).toEqual([[match, "count", { counter: "innings", delta: -1 }], [match, "count", { counter: "innings", delta: 1 }]]);
});

test("records opponent scratch only for active opponent", async () => {
  const { user, mutate, match } = detail({ ...active, current_shooter: "opponent" });
  expect(button("Add Merk scratches")).toBeDisabled();
  await user.click(button("Add Alex scratches"));
  expect(mutate).toHaveBeenCalledExactlyOnceWith(match, "count", { counter: "opponent_scratches", delta: 1 });
});

test("corrects an existing scratch", async () => {
  const { user, mutate, match } = detail({ ...active, player_scratches: 1 });
  await user.click(button("Subtract Merk scratches"));
  expect(mutate).toHaveBeenCalledExactlyOnceWith(match, "count", { counter: "player_scratches", delta: -1 });
});

test("subtracts a recorded nine-ball point", async () => {
  const { user, mutate, match } = detail({ ...active, game_type: "nine_ball", race_unit: "points", point_order: "12" });
  await user.click(button("Subtract Alex regular balls"));
  expect(mutate).toHaveBeenCalledExactlyOnceWith(match, "point", { side: "opponent", delta: -1 });
});

test("blocks additional regular balls after eight", () => {
  detail({ ...active, game_type: "nine_ball", race_unit: "points", point_order: "11112222" });
  expect(button("Add Merk regular balls")).toBeDisabled();
  expect(button("Add Alex regular balls")).toBeDisabled();
});

test("changes players between racks", async () => {
  const { user, mutate, match } = detail();
  await user.click(button("Change players"));
  const input = screen.getByLabelText("Player 2", { exact: true });
  await user.clear(input);
  await user.type(input, "sam");
  await user.click(button("Save players"));
  expect(mutate).toHaveBeenCalledExactlyOnceWith(match, "change_players", { player_name: "Me", opponent_name: "Sam" });
  await waitFor(() => expect(button("Change players")).toBeVisible());
});

test("cancels player changes without saving", async () => {
  const { user, mutate } = detail();
  await user.click(button("Change players"));
  await user.click(button("Cancel"));
  expect(button("Change players")).toBeVisible();
  expect(mutate).not.toHaveBeenCalled();
});

test.each([["Undo last game", "undo"], ["End match", "finish"], ["Delete match", "delete"]])("confirms %s before mutating", async (label, action) => {
  const { user, mutate, match } = detail(completed);
  await user.click(button(label));
  expect(mutate).not.toHaveBeenCalled();
  await user.click(button("Confirm"));
  expect(mutate).toHaveBeenCalledExactlyOnceWith(match, action, {});
  await waitFor(() => expect(screen.queryByRole("button", { name: "Confirm" })).not.toBeInTheDocument());
});

test("failed deletion retains confirmation and can be cancelled", async () => {
  const { user, mutate } = detail({}, false);
  await user.click(button("Delete match"));
  await user.click(button("Confirm"));
  expect(mutate).toHaveBeenCalledOnce();
  expect(button("Confirm")).toBeVisible();
  await user.click(button("Cancel"));
  expect(screen.queryByRole("button", { name: "Confirm" })).not.toBeInTheDocument();
});

test("reopens a manually ended session", async () => {
  const { user, mutate, match } = detail({ ...completed, finished: true, manually_finished: true, winner: "player" });
  await user.click(button("Reopen match"));
  expect(mutate).toHaveBeenCalledExactlyOnceWith(match, "reopen", {});
});

test("edits classification and scratch preference on an existing match", async () => {
  const onSave = vi.fn();
  render(<MatchForm match={base} names={["Me", "Alex"]} selfName="Merk" busy={false} onSave={onSave} />);
  const user = userEvent.setup();
  await user.selectOptions(screen.getByLabelText("Classification"), "competitive");
  await user.selectOptions(screen.getByLabelText("Track scratches"), "no");
  await user.click(button("Save match"));
  expect(onSave).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ classification: "competitive", track_scratches: false, player_name: "Me", opponent_name: "Alex" }));
});

test.each(["racks", "points"] as const)("summarizes every rotating session participant by %s", raceUnit => {
  detail({
    finished: true,
    manually_finished: true,
    mixed_players: true,
    opponent_name: "Sam",
    game_type: raceUnit === "points" ? "nine_ball" : "eight_ball",
    race_unit: raceUnit,
    games: [
      { ...game, point_order: "1112" },
      { ...game, id: 2, game_number: 2, opponent_name: "Sam", point_order: "111" },
      { ...game, id: 3, game_number: 3, player_name: "Alex", opponent_name: "Me", point_order: "112" }
    ]
  });
  const summary = within(screen.getByLabelText("Session scores"));
  const merk = summary.getByText("Merk").parentElement;
  const alex = summary.getByText("Alex").parentElement;
  const sam = summary.getByText("Sam").parentElement;
  expect(merk).toHaveTextContent("2 racks won");
  expect(merk).toHaveTextContent("3 racks played");
  expect(merk).toHaveTextContent("67% win rate");
  expect(alex).toHaveTextContent("1 rack won");
  expect(alex).toHaveTextContent("2 racks played");
  expect(alex).toHaveTextContent("50% win rate");
  expect(sam).toHaveTextContent("0 racks won");
  expect(sam).toHaveTextContent("1 rack played");
  expect(sam).toHaveTextContent("0% win rate");
  if (raceUnit === "points") {
    expect(merk).toHaveTextContent("7 saved pts");
    expect(alex).toHaveTextContent("3 saved pts");
    expect(sam).toHaveTextContent("0 saved pts");
  }
  expect(screen.queryByRole("button", { name: "Alex won game" })).not.toBeInTheDocument();
});

test.each([null, 1, 3])("shows participation stats in a completed two-player match with opponent target %s", target => {
  detail({
    ...completed,
    finished: true,
    winner: "player",
    player_race_to: target == null ? null : 1,
    opponent_race_to: target
  });
  const summary = within(screen.getByLabelText("Session scores"));
  const merk = summary.getByText("Merk").parentElement;
  const alex = summary.getByText("Alex").parentElement;
  expect(merk).toHaveTextContent("1 rack won");
  expect(merk).toHaveTextContent("1 rack played");
  expect(merk).toHaveTextContent("100% win rate");
  expect(alex).toHaveTextContent("0 racks won");
  expect(alex).toHaveTextContent("1 rack played");
  expect(alex).toHaveTextContent("0% win rate");
  if (target != null) {
    expect(merk).toHaveTextContent("Race score: 1 / 1 racks");
    expect(alex).toHaveTextContent("Race score: 0 / " + target + " racks");
  }
});

test("preserves points race targets in completed two-player summaries", () => {
  detail({
    ...completed,
    finished: true,
    winner: "player",
    game_type: "nine_ball",
    race_unit: "points",
    player_race_to: 4,
    opponent_race_to: 5,
    games: [{ ...game, point_order: "111122" }]
  });
  const summary = within(screen.getByLabelText("Session scores"));
  expect(summary.getByText("Merk").parentElement).toHaveTextContent("Race score: 4 / 4 pts");
  expect(summary.getByText("Alex").parentElement).toHaveTextContent("Race score: 2 / 5 pts");
});
