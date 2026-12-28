// Shared scoring/history shapes from Apa::PracticeMatchesController#serialize.
export type PlayerSide = "player" | "opponent";
export type GameType = "eight_ball" | "nine_ball";
export type MatchWinner = PlayerSide | "tie";
export type FinishReason = "eight_made" | "eight_scratch" | "eight_wrong_pocket" | "eight_early" | "eight_on_break";

export interface PlayerNames {
  player_name: string;
  opponent_name: string;
}

export interface RaceTargets {
  player_race_to?: number | null;
  opponent_race_to?: number | null;
}

export interface TurnDuration {
  side: PlayerSide;
  seconds: number;
  reason: string;
  index: number;
}

export interface PracticeGame {
  created_at?: string;
  half_inning?: boolean;
  turn_durations?: TurnDuration[];
  id: number;
  game_number: number;
  player_name: string;
  opponent_name: string;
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
  created_at?: string;
  turn_durations?: TurnDuration[];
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

export type RaceUnit = "racks" | "points";
export type Classification = "practice" | "competitive";
export type RaceFormat = "open" | "even" | "handicap";
export type LiveCounter =
  "innings" | "player_defensive_shots" | "opponent_defensive_shots" | "player_scratches" | "opponent_scratches";
export type ScratchCounter = "player_scratches" | "opponent_scratches";
export type CounterDelta = -1 | 1;
export type ScoreTotals = Record<PlayerSide, number>;
export type PlayerPair = { player_name: string; opponent_name: string };

// Fully serialized records used by the live scoring UI; the analytics
// interfaces above remain tolerant of older, incomplete history projections.
export interface SavedPracticeGame extends PracticeGame, PlayerPair {
  player_name: string;
  opponent_name: string;
  point_order: string;
  breaker: PlayerSide | null;
  finish_reason: FinishReason | null;
  player_scratches: number | null;
  opponent_scratches: number | null;
}

export interface SavedPracticeMatch extends PracticeMatch, PlayerPair, Record<LiveCounter, number> {
  player_name: string;
  opponent_name: string;
  player_race_to: number | null;
  opponent_race_to: number | null;
  game_type: GameType;
  race_unit: RaceUnit;
  classification: Classification;
  revision: number;
  point_order: string;
  finished: boolean;
  mixed_players: boolean;
  manually_finished: boolean;
  game_started: boolean;
  current_turn_started_at?: string | null;
  half_inning: boolean;
  track_scratches: boolean;
  can_choose_breaker: boolean;
  turn_start: PlayerSide | null;
  current_shooter: PlayerSide | null;
  breaker: PlayerSide | null;
  lag_winner_name: string | null;
  winner: MatchWinner | null;
  scores: ScoreTotals;
  points: ScoreTotals;
  race_scores: ScoreTotals;
  games: SavedPracticeGame[];
}

export type PracticeMetadata = PlayerPair & {
  played_on: string;
  player_race_to: number | null;
  opponent_race_to: number | null;
  track_scratches: boolean;
  classification: Classification;
} & ({ game_type: "eight_ball"; race_unit: "racks" } | { game_type: "nine_ball"; race_unit: RaceUnit });

export type GameEditPayload = {
  game_id: number;
  winner: PlayerSide;
  breaker: PlayerSide | null;
  innings: number;
  player_defensive_shots: number;
  opponent_defensive_shots: number;
  player_scratches: number | null;
  opponent_scratches: number | null;
} & (PlayerPair | { player_name?: never; opponent_name?: never }) &
  ({ point_order: string; finish_reason?: never } | { finish_reason: FinishReason | null; point_order?: never });

interface ActionPayloads {
  record_lag: { side: PlayerSide | null };
  choose_breaker: { breaker: PlayerSide | null };
  end_turn: { side: PlayerSide };
  count: { counter: LiveCounter; delta: CounterDelta };
  point: { side: PlayerSide; delta: CounterDelta };
  win: { winner: PlayerSide; finish_reason?: FinishReason | null };
  change_players: PlayerPair;
  edit_game: GameEditPayload;
  edit_match: PracticeMetadata;
}

type EmptyAction = "start_game" | "cancel_game" | "undo_turn" | "finish" | "reopen" | "undo" | "delete";
type PayloadActionArgs = { [K in keyof ActionPayloads]: [action: K, data: ActionPayloads[K]] }[keyof ActionPayloads];
export type PracticeActionArgs =
  PayloadActionArgs | [action: EmptyAction] | [action: EmptyAction, data: Record<string, never>];

export type PracticeUpdate = { revision: number } & (
  { [K in keyof ActionPayloads]: { action: K } & ActionPayloads[K] }[keyof ActionPayloads] | { action: EmptyAction }
);

// Keep the action and its associated fields correlated when flattening the
// typed scoring command into the Rails PATCH body.
export function practiceUpdate(revision: number, ...[action, data]: PracticeActionArgs): PracticeUpdate {
  switch (action) {
    case "record_lag":
      return { action, revision, ...data };
    case "choose_breaker":
      return { action, revision, ...data };
    case "end_turn":
      return { action, revision, ...data };
    case "count":
      return { action, revision, ...data };
    case "point":
      return { action, revision, ...data };
    case "win":
      return { action, revision, ...data };
    case "change_players":
      return { action, revision, ...data };
    case "edit_game":
      return { action, revision, ...data };
    case "edit_match":
      return { action, revision, ...data };
    default:
      return { action, revision };
  }
}

export interface PracticeListResponse {
  matches: SavedPracticeMatch[];
  practice_display_name: string;
}
export type PracticeSaveResponse = { match: SavedPracticeMatch; id?: number } | { match: null; id: number };
export interface PracticePreferenceResponse {
  practice_display_name: string;
}
export type PracticeFilters = Partial<
  Record<"from" | "to" | "game" | "player" | "opponent" | "classification" | "format", string>
>;

export interface OfficialComparisonResponse {
  discipline: "eight_ball";
  teams: {
    team_id: string;
    team_name: string;
    synced_at: string | null;
    players: { name: string; matches_played?: number | null; matches_won?: number | null }[];
  }[];
}
