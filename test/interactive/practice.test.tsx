import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { MatchForm, MatchDetail } from "../../app/javascript/apa/PracticeScreen.tsx";

function form() {
  const onSave = vi.fn();
  const onCancel = vi.fn();
  render(<MatchForm names={["Alex"]} selfName="Merk" busy={false} onSave={onSave} onCancel={onCancel} />);
  return { user: userEvent.setup(), onSave, onCancel };
}

test("rejects duplicate names and submits canonical open-ended players", async () => {
  const { user, onSave } = form();
  const opponent = screen.getByLabelText("Player 2", { exact: true });
  const start = screen.getByRole("button", { name: "Start match" });
  expect(start).toBeDisabled();
  await user.type(opponent, "merk");
  expect(start).toBeDisabled();
  await user.clear(opponent);
  await user.type(opponent, "alex");
  await user.click(start);
  expect(onSave).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
    player_name: "Me", opponent_name: "Alex", game_type: "eight_ball",
    race_unit: "racks", player_race_to: null, opponent_race_to: null, track_scratches: true
  }));
});

test("handicapped nine-ball presets update targets and submitted payload", async () => {
  const { user, onSave } = form();
  await user.type(screen.getByLabelText("Player 2", { exact: true }), "Alex");
  await user.selectOptions(screen.getByLabelText("Game", { exact: true }), "nine_ball");
  await user.selectOptions(screen.getByLabelText("Match format"), "handicap");
  await user.selectOptions(screen.getByLabelText("Player 1 APA skill level preset"), "3");
  await user.selectOptions(screen.getByLabelText("Player 2 APA skill level preset"), "5");
  expect(screen.getByLabelText("Player 1 points to win")).toHaveValue(25);
  expect(screen.getByLabelText("Player 2 points to win")).toHaveValue(38);
  await user.click(screen.getByRole("button", { name: "Start match" }));
  expect(onSave).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
    game_type: "nine_ball", race_unit: "points", player_race_to: 25, opponent_race_to: 38
  }));
});

test("switching disciplines resets scoring and even-race targets", async () => {
  const { user, onSave } = form();
  await user.type(screen.getByLabelText("Player 2", { exact: true }), "Alex");
  await user.selectOptions(screen.getByLabelText("Game", { exact: true }), "nine_ball");
  await user.selectOptions(screen.getByLabelText("Match format"), "even");
  expect(screen.getByLabelText("points to win (both)")).toHaveValue(25);
  await user.selectOptions(screen.getByLabelText("Game", { exact: true }), "eight_ball");
  expect(screen.queryByLabelText("Score by")).not.toBeInTheDocument();
  expect(screen.getByLabelText("racks to win (both)")).toHaveValue(5);
  await user.click(screen.getByRole("button", { name: "Start match" }));
  expect(onSave).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ race_unit: "racks", player_race_to: 5, opponent_race_to: 5 }));
});

test("cancel does not submit the match", async () => {
  const { user, onSave, onCancel } = form();
  await user.click(screen.getByRole("button", { name: "Cancel" }));
  expect(onCancel).toHaveBeenCalledOnce();
  expect(onSave).not.toHaveBeenCalled();
});

const base: React.ComponentProps<typeof MatchDetail>["match"] = { id: 1, revision: 1, classification: "practice", finished: false, mixed_players: false, manually_finished: false, half_inning: false, turn_start: false, current_shooter: null, breaker: null, lag_winner_name: null, winner: null, race_scores: {player: 0, opponent: 0}, player_name: "Me", opponent_name: "Alex", played_on: "2026-12-25", game_type: "eight_ball", race_unit: "racks", player_race_to: null, opponent_race_to: null, games: [], scores: { player: 0, opponent: 0 }, points: { player: 0, opponent: 0 }, track_scratches: true, innings: 0, player_defensive_shots: 0, opponent_defensive_shots: 0, player_scratches: 0, opponent_scratches: 0, point_order: "", can_choose_breaker: true, game_started: false };

function detail(overrides: Partial<React.ComponentProps<typeof MatchDetail>["match"]> = {}, mutate = vi.fn().mockResolvedValue(true)) {
  const match = { ...base, ...overrides };
  render(<MatchDetail match={match} names={["Me", "Alex"]} selfName="Merk" busy={false} mutate={mutate} onBack={vi.fn()} />);
  return { match, mutate, user: userEvent.setup() };
}

test("records lag and breaker without starting the rack", async () => {
  const { user, mutate, match } = detail();
  await user.selectOptions(screen.getByLabelText("Actual lag winner (optional)"), "opponent");
  await user.selectOptions(screen.getByLabelText("Choose first breaker"), "player");
  expect(mutate.mock.calls).toEqual([[match, "record_lag", { side: "opponent" }], [match, "choose_breaker", { breaker: "player" }]]);
  expect(screen.getByRole("button", { name: "Start game" })).toBeDisabled();
});

test("starts a rack with a selected breaker", async () => {
  const { user, mutate, match } = detail({ breaker: "player" });
  await user.click(screen.getByRole("button", { name: "Start game" }));
  expect(mutate).toHaveBeenCalledExactlyOnceWith(match, "start_game", {});
});

test("eight-ball result requires confirmation and records final scratch reason", async () => {
  const { user, mutate, match } = detail({ game_started: true, breaker: "player", current_shooter: "player" });
  await user.click(screen.getByRole("button", { name: "Merk won game" }));
  expect(mutate).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: /Alex scratched on the 8-ball/ }));
  expect(mutate).toHaveBeenCalledExactlyOnceWith(match, "win", { winner: "player", finish_reason: "eight_scratch" });
  await waitFor(() => expect(screen.queryByText("How did Merk win?")).not.toBeInTheDocument());
});

test("failed result mutation retains confirmation for retry", async () => {
  const { user, mutate } = detail({ game_started: true, breaker: "player", current_shooter: "player" }, vi.fn().mockResolvedValue(false));
  await user.click(screen.getByRole("button", { name: "Merk won game" }));
  await user.click(screen.getByRole("button", { name: "Merk made the 8-ball" }));
  expect(mutate).toHaveBeenCalledOnce();
  expect(screen.getByText("How did Merk win?")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Cancel" }));
  expect(screen.queryByText("How did Merk win?")).not.toBeInTheDocument();
});

test("nine-ball points and active shooter controls dispatch correct actions", async () => {
  const { user, mutate, match } = detail({ game_type: "nine_ball", race_unit: "points", game_started: true, breaker: "player", current_shooter: "player" });
  expect(screen.getByRole("button", { name: "Add Alex defenses" })).toBeDisabled();
  await user.click(screen.getByRole("button", { name: "Add Merk regular balls" }));
  await user.click(screen.getByRole("button", { name: "Add Merk defenses" }));
  const turns = screen.getAllByRole("button", { name: "Done shooting" });
  expect(turns[1]).toBeDisabled();
  await user.click(turns[0]);
  await user.click(screen.getByRole("button", { name: "Merk 9-ball +2" }));
  expect(mutate.mock.calls).toEqual([
    [match, "point", { side: "player", delta: 1 }],
    [match, "count", { counter: "player_defensive_shots", delta: 1 }],
    [match, "end_turn", { side: "player" }],
    [match, "win", { winner: "player" }]
  ]);
});
