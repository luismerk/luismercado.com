import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { MatchForm, MatchDetail } from "../../app/javascript/apa/PracticeScreen.jsx";

const base = { player_name: "Me", opponent_name: "Alex", played_on: "2026-12-25", game_type: "eight_ball", race_unit: "racks", player_race_to: null, opponent_race_to: null, games: [], scores: { player: 0, opponent: 0 }, points: { player: 0, opponent: 0 }, track_scratches: true, innings: 0, player_defensive_shots: 0, opponent_defensive_shots: 0, player_scratches: 0, opponent_scratches: 0, point_order: "", can_choose_breaker: true, game_started: false };
const active = { game_started: true, breaker: "player", current_shooter: "player" };
const game = { id: 1, game_number: 1, player_name: "Me", opponent_name: "Alex", winner: "player", breaker: "player", innings: 2, player_defensive_shots: 0, opponent_defensive_shots: 0, player_scratches: 0, opponent_scratches: 0, point_order: "", finish_reason: "eight_made" };
const completed = { games: [game], scores: { player: 1, opponent: 0 } };
const button = name => screen.getByRole("button", { name, exact: true });
function detail(overrides = {}, success = true) {
  const match = { ...base, ...overrides };
  const mutate = vi.fn().mockResolvedValue(success);
  const onBack = vi.fn();
  render(<MatchDetail match={match} names={["Me", "Alex", "Sam"]} selfName="Merk" busy={false} mutate={mutate} onBack={onBack} />);
  return { match, mutate, onBack, user: userEvent.setup() };
}

function form(overrides = {}) {
  const onSave = vi.fn(), onCancel = vi.fn();
  render(<MatchForm names={["Me", "Alex", "Sam"]} selfName="Merk" busy={false} onSave={onSave} onCancel={onCancel} {...overrides} />);
  return { user: userEvent.setup(), onSave, onCancel };
}
const select = (user, label, value) => user.selectOptions(screen.getByLabelText(label, { exact: true }), value);
async function opponent(user) { await user.type(screen.getByLabelText("Player 2", { exact: true }), "Alex"); }

test.each([["1",14],["2",19],["4",31],["6",46],["7",55],["8",65],["9",75]])("even nine-ball preset SL%s submits correct target", async (sl, target) => {
  const { user, onSave } = form();
  await opponent(user);
  await select(user, "Game", "nine_ball");
  await select(user, "Match format", "even");
  await select(user, "APA skill level preset (both)", sl);
  expect(screen.getByLabelText("points to win (both)")).toHaveValue(target);
  await user.click(button("Start match"));
  expect(onSave).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ player_race_to: target, opponent_race_to: target }));
});

test("custom nine-ball target is retained in submitted even race", async () => {
  const { user, onSave } = form();
  await opponent(user);
  await select(user, "Game", "nine_ball");
  await select(user, "Match format", "even");
  const input = screen.getByLabelText("points to win (both)");
  await user.clear(input);
  await user.type(input, "33");
  expect(screen.getByLabelText("APA skill level preset (both)")).toHaveValue("");
  await user.click(button("Start match"));
  expect(onSave).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ player_race_to: 33, opponent_race_to: 33 }));
});

test("nine-ball rack race resets point targets and removes presets", async () => {
  const { user, onSave } = form();
  await opponent(user);
  await select(user, "Game", "nine_ball");
  await select(user, "Match format", "even");
  await select(user, "Score by", "racks");
  expect(screen.getByLabelText("racks to win (both)")).toHaveValue(5);
  expect(screen.queryByLabelText("APA skill level preset (both)")).not.toBeInTheDocument();
  await user.click(button("Start match"));
  expect(onSave).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ game_type: "nine_ball", race_unit: "racks", player_race_to: 5 }));
});

test("switching to open session discards fixed targets from payload", async () => {
  const { user, onSave } = form();
  await opponent(user);
  await select(user, "Match format", "handicap");
  await select(user, "Match format", "open");
  await user.click(button("Start match"));
  expect(onSave).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ player_race_to: null, opponent_race_to: null }));
});

test("new match supports two other participants", async () => {
  const { user, onSave } = form();
  const first = screen.getByLabelText("Player 1", { exact: true });
  await user.clear(first);
  await user.type(first, "sam");
  await opponent(user);
  await user.click(button("Start match"));
  expect(onSave).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ player_name: "Sam", opponent_name: "Alex" }));
});

test("new opponent name is trimmed before submission", async () => {
  const { user, onSave } = form();
  await user.type(screen.getByLabelText("Player 2", { exact: true }), "  Taylor  ");
  await user.click(button("Start match"));
  expect(onSave).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ opponent_name: "Taylor" }));
});

test("fixed race with completed racks preserves original participants", async () => {
  const { user, onSave } = form({ match: { ...base, ...completed, player_race_to: 5, opponent_race_to: 5 } });
  expect(screen.getByLabelText("Player 1", { exact: true })).toBeDisabled();
  expect(screen.getByLabelText("Game", { exact: true })).toBeDisabled();
  await select(user, "Classification", "competitive");
  await user.click(button("Save match"));
  expect(onSave).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ player_name: "Me", opponent_name: "Alex", classification: "competitive" }));
});

test("active rack prevents changing scratch tracking", () => {
  form({ match: { ...base, ...active } });
  expect(screen.getByLabelText("Track scratches")).toBeDisabled();
  expect(screen.getByLabelText("Player 2", { exact: true })).toBeDisabled();
});

test("busy form disables submission and cancellation", () => {
  form({ match: base, busy: true });
  expect(button("Save match")).toBeDisabled();
  expect(button("Cancel")).toBeDisabled();
});

test("clears previously recorded lag winner", async () => {
  const { user, mutate, match } = detail({ lag_winner_name: "Me" });
  await select(user, "Actual lag winner (optional)", "");
  expect(mutate).toHaveBeenCalledExactlyOnceWith(match, "record_lag", { side: null });
});

test("clears selected breaker before starting rack", async () => {
  const { user, mutate, match } = detail({ breaker: "player" });
  await select(user, "Choose first breaker", "");
  expect(mutate).toHaveBeenCalledExactlyOnceWith(match, "choose_breaker", { breaker: null });
});

test("next rack chooses breaker without offering another lag", async () => {
  const { user, mutate, match } = detail(completed);
  expect(screen.queryByLabelText("Actual lag winner (optional)")).not.toBeInTheDocument();
  await select(user, "Choose next breaker", "opponent");
  expect(mutate).toHaveBeenCalledExactlyOnceWith(match, "choose_breaker", { breaker: "opponent" });
});

test("undo shooting turn dispatches correction for recorded half inning", async () => {
  const { user, mutate, match } = detail({ ...active, half_inning: true, turn_start: { innings: 0 } });
  await user.click(button("Undo last shooting turn"));
  expect(mutate).toHaveBeenCalledExactlyOnceWith(match, "undo_turn", {});
});

test("match settings edit submits through match mutation", async () => {
  const { user, mutate, match } = detail();
  await user.click(button("Edit match"));
  await select(user, "Classification", "competitive");
  await user.click(button("Save match"));
  expect(mutate).toHaveBeenCalledExactlyOnceWith(match, "edit_match", expect.objectContaining({ classification: "competitive" }));
  await waitFor(() => expect(button("Edit match")).toBeVisible());
});
