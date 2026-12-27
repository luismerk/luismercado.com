import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import { MatchDetail } from "../../app/javascript/apa/PracticeScreen.tsx";

export const base: React.ComponentProps<typeof MatchDetail>["match"] = { id: 1, revision: 1, classification: "practice", finished: false, mixed_players: false, manually_finished: false, half_inning: false, turn_start: null, current_shooter: null, breaker: null, lag_winner_name: null, winner: null, race_scores: {player: 0, opponent: 0}, player_name: "Me", opponent_name: "Alex", played_on: "2026-12-25", game_type: "eight_ball", race_unit: "racks", player_race_to: null, opponent_race_to: null, games: [], scores: { player: 0, opponent: 0 }, points: { player: 0, opponent: 0 }, track_scratches: true, innings: 0, player_defensive_shots: 0, opponent_defensive_shots: 0, player_scratches: 0, opponent_scratches: 0, point_order: "", can_choose_breaker: true, game_started: false };
export const active = { game_started: true, breaker: "player", current_shooter: "player" } as const;
export const game: React.ComponentProps<typeof MatchDetail>["match"]["games"][number] = { id: 1, game_number: 1, player_name: "Me", opponent_name: "Alex", winner: "player", breaker: "player", innings: 2, player_defensive_shots: 0, opponent_defensive_shots: 0, player_scratches: 0, opponent_scratches: 0, point_order: "", finish_reason: "eight_made" };
export const completed = { games: [game], scores: { player: 1, opponent: 0 } };
export const button = (name: string) => screen.getByRole("button", { name });
export function detail(overrides: Partial<React.ComponentProps<typeof MatchDetail>["match"]> = {}, success = true) {
  const match = { ...base, ...overrides };
  const mutate = vi.fn().mockResolvedValue(success);
  const onBack = vi.fn();
  render(<MatchDetail match={match} names={["Me", "Alex", "Sam"]} selfName="Merk" busy={false} mutate={mutate} onBack={onBack} />);
  return { match, mutate, onBack, user: userEvent.setup() };
}
