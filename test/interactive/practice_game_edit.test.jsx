import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { MatchDetail } from "../../app/javascript/apa/PracticeScreen.tsx";

import { base, active, game, completed, button, detail } from "./practice_detail_fixture.jsx";

function edit(overrides = {}, gameOverrides = {}, success = true) {
  return detail({ ...completed, ...overrides, games: [{ ...game, ...gameOverrides }] }, success);
}

test("edits winner and breaker independently", async () => {
  const { user, mutate, match } = edit();
  await user.click(button("Edit game 1"));
  await user.selectOptions(screen.getByLabelText("Winner"), "opponent");
  await user.selectOptions(screen.getByLabelText("Breaker"), "opponent");
  await user.click(button("Save game"));
  expect(mutate).toHaveBeenCalledExactlyOnceWith(match, "edit_game", expect.objectContaining({ game_id: 1, winner: "opponent", breaker: "opponent" }));
});

test("removes an incorrectly recorded breaker", async () => {
  const { user, mutate, match } = edit();
  await user.click(button("Edit game 1"));
  await user.selectOptions(screen.getByLabelText("Breaker"), "");
  await user.click(button("Save game"));
  expect(mutate).toHaveBeenCalledExactlyOnceWith(match, "edit_game", expect.objectContaining({ breaker: null }));
});

test.each([["eight_wrong_pocket"], ["eight_early"], ["eight_on_break"], [""]])("corrects historical finish reason to %s", async reason => {
  const { user, mutate, match } = edit();
  await user.click(button("Edit game 1"));
  await user.selectOptions(screen.getByLabelText("Finish reason"), reason);
  await user.click(button("Save game"));
  expect(mutate).toHaveBeenCalledExactlyOnceWith(match, "edit_game", expect.objectContaining({ finish_reason: reason || null }));
});

test("removes unrecorded scratch totals rather than saving zeroes", async () => {
  const { user, mutate, match } = edit({}, { player_scratches: 2, opponent_scratches: 3 });
  await user.click(button("Edit game 1"));
  await user.selectOptions(screen.getByLabelText("Scratch totals"), "no");
  expect(screen.queryByLabelText("Merk scratches")).not.toBeInTheDocument();
  await user.click(button("Save game"));
  expect(mutate).toHaveBeenCalledExactlyOnceWith(match, "edit_game", expect.objectContaining({ player_scratches: null, opponent_scratches: null }));
});

test("restores scratch tracking for a historical game", async () => {
  const { user, mutate, match } = edit({}, { player_scratches: null, opponent_scratches: null });
  await user.click(button("Edit game 1"));
  await user.selectOptions(screen.getByLabelText("Scratch totals"), "yes");
  const input = screen.getByLabelText("Alex scratches");
  await user.clear(input);
  await user.type(input, "3");
  await user.click(button("Save game"));
  expect(mutate).toHaveBeenCalledExactlyOnceWith(match, "edit_game", expect.objectContaining({ player_scratches: 0, opponent_scratches: 3 }));
});

test("requires losing player's final scratch in edited result", async () => {
  const { user, mutate } = edit();
  await user.click(button("Edit game 1"));
  await user.selectOptions(screen.getByLabelText("Finish reason"), "eight_scratch");
  expect(screen.getByLabelText("Alex scratches")).toHaveAttribute("min", "1");
  await user.click(button("Save game"));
  expect(mutate).not.toHaveBeenCalled();
});

test("moves final scratch minimum when winner changes", async () => {
  const { user } = edit({}, { finish_reason: "eight_scratch", opponent_scratches: 1 });
  await user.click(button("Edit game 1"));
  await user.selectOptions(screen.getByLabelText("Winner"), "opponent");
  expect(screen.getByLabelText("Merk scratches")).toHaveAttribute("min", "1");
  expect(screen.getByLabelText("Alex scratches")).toHaveAttribute("min", "0");
});

test("corrects historical innings and defenses", async () => {
  const { user, mutate, match } = edit();
  await user.click(button("Edit game 1"));
  for (const [label, value] of [["Innings", "7"], ["Merk defenses", "2"], ["Alex defenses", "4"]]) {
    const input = screen.getByLabelText(label, { exact: true });
    await user.clear(input);
    await user.type(input, value);
  }
  await user.click(button("Save game"));
  expect(mutate).toHaveBeenCalledExactlyOnceWith(match, "edit_game", expect.objectContaining({ innings: 7, player_defensive_shots: 2, opponent_defensive_shots: 4 }));
});

test("corrects historical participants in an open session", async () => {
  const { user, mutate, match } = edit();
  await user.click(button("Edit game 1"));
  const input = screen.getByLabelText("Player 2", { exact: true });
  await user.clear(input);
  await user.type(input, "sam");
  await user.click(button("Save game"));
  expect(mutate).toHaveBeenCalledExactlyOnceWith(match, "edit_game", expect.objectContaining({ player_name: "Me", opponent_name: "Sam" }));
});

test("fixed race locks historical participants and omits them from payload", async () => {
  const { user, mutate } = edit({ player_race_to: 5, opponent_race_to: 5 });
  await user.click(button("Edit game 1"));
  expect(screen.getByLabelText("Player 1", { exact: true })).toBeDisabled();
  expect(screen.getByLabelText("Player 2", { exact: true })).toBeDisabled();
  await user.click(button("Save game"));
  expect(mutate.mock.calls[0][2]).not.toHaveProperty("player_name");
  expect(mutate.mock.calls[0][2]).not.toHaveProperty("opponent_name");
});

test("rejects duplicate historical participants", async () => {
  const { user, mutate } = edit();
  await user.click(button("Edit game 1"));
  const input = screen.getByLabelText("Player 2", { exact: true });
  await user.clear(input);
  await user.type(input, "merk");
  expect(button("Save game")).toBeDisabled();
  expect(mutate).not.toHaveBeenCalled();
});

test("cancel discards historical edits", async () => {
  const { user, mutate } = edit();
  await user.click(button("Edit game 1"));
  await user.selectOptions(screen.getByLabelText("Winner"), "opponent");
  await user.click(button("Cancel"));
  await user.click(button("Edit game 1"));
  expect(screen.getByLabelText("Winner")).toHaveValue("player");
  expect(mutate).not.toHaveBeenCalled();
});

test("failed historical edit remains open", async () => {
  const { user, mutate } = edit({}, {}, false);
  await user.click(button("Edit game 1"));
  await user.click(button("Save game"));
  expect(mutate).toHaveBeenCalledOnce();
  expect(button("Save game")).toBeVisible();
});

const nine = { game_type: "nine_ball", race_unit: "points" };
test("nine-ball historical edit strips final two points from order", async () => {
  const { user, mutate, match } = edit(nine, { point_order: "1211" });
  await user.click(button("Edit game 1"));
  await user.click(button("Save game"));
  expect(mutate).toHaveBeenCalledExactlyOnceWith(match, "edit_game", expect.objectContaining({ point_order: "12" }));
});

test("nine-ball historical edit appends regular balls and undoes last", async () => {
  const { user, mutate, match } = edit(nine, { point_order: "1211" });
  await user.click(button("Edit game 1"));
  await user.click(button("+1 Alex"));
  await user.click(button("+1 Merk"));
  await user.click(button("Undo last ball"));
  await user.click(button("Save game"));
  expect(mutate).toHaveBeenCalledExactlyOnceWith(match, "edit_game", expect.objectContaining({ point_order: "122" }));
});

test("nine-ball historical edit switches ownership of a recorded ball", async () => {
  const { user, mutate, match } = edit(nine, { point_order: "1211" });
  await user.click(button("Edit game 1"));
  await user.click(button("Merk"));
  await user.click(button("Save game"));
  expect(mutate).toHaveBeenCalledExactlyOnceWith(match, "edit_game", expect.objectContaining({ point_order: "22" }));
});

test("nine-ball historical edit limits regular ball count to eight", async () => {
  const { user } = edit(nine, { point_order: "1111222211" });
  await user.click(button("Edit game 1"));
  expect(button("+1 Merk")).toBeDisabled();
  expect(button("+1 Alex")).toBeDisabled();
  await user.click(button("Undo last ball"));
  expect(button("+1 Merk")).toBeEnabled();
});
