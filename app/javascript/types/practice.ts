// Shared scoring/history shapes from Apa::PracticeMatchesController#serialize.
export type PlayerSide = "player" | "opponent";
export type GameType = "eight_ball" | "nine_ball";
export type MatchWinner = PlayerSide | "tie";
export type FinishReason = "eight_made" | "eight_scratch" | "eight_wrong_pocket" | "eight_early" | "eight_on_break";

export interface PlayerNames {
  player_name?: string | null;
  opponent_name: string;
}

export interface RaceTargets {
  player_race_to?: number | null;
  opponent_race_to?: number | null;
}

export interface PracticeGame {
  id: number;
  game_number: number;
  player_name?: string | null;
  opponent_name?: string | null;
  winner: PlayerSide;
  breaker?: PlayerSide | null;
  point_order?: string | null;
  finish_reason?: string | null;
  innings: number;
  player_defensive_shots: number;
  opponent_defensive_shots: number;
  player_scratches?: number | null;
  opponent_scratches?: number | null;
}

export interface PracticeMatch extends PlayerNames, RaceTargets {
  id: number;
  played_on: string;
  game_type: GameType;
  race_unit?: "points" | "racks";
  finished?: boolean;
  mixed_players?: boolean;
  winner?: MatchWinner | null;
  classification?: "practice" | "competitive";
  lag_winner_name?: string | null;
  track_scratches?: boolean;
  games: PracticeGame[];
}
