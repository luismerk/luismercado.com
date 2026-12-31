import type { DataCoverageResult, HistoryProgress } from "./apaSync.ts";

// Frontend contracts for Rails-serialized APA data. Older snapshots omit some
// fields from the normalized HistoryEvidence projection.
export type ExternalId = string;
export type PlayerId = number | string;
export type Nullable<T> = T | null;

export interface IdentifiedTeam {
  external_id: ExternalId;
}

export interface NamedTeam extends IdentifiedTeam {
  name: string;
}

export interface SessionContext {
  session_external_id?: Nullable<ExternalId>;
  session_name?: Nullable<string>;
  session_year?: Nullable<number>;
}

export type HistoryTeam = NamedTeam & SessionContext;

export interface SkillPlayer {
  skill_level?: Nullable<number>;
  provisional_skill?: boolean;
}

export interface RosterPlayer extends SkillPlayer {
  external_id?: Nullable<ExternalId>;
  alias_external_id?: Nullable<ExternalId>;
  name: string;
}

export interface PlanningPlayer extends SkillPlayer {
  id: PlayerId;
}

export interface PlayerMatchCounts {
  matches_played?: Nullable<number>;
  matches_won?: Nullable<number>;
}

export interface ScoreObservation extends SessionContext {
  external_id: ExternalId;
  match_external_id?: Nullable<ExternalId>;
  match_position?: Nullable<number>;
  player_external_id?: Nullable<ExternalId>;
  alias_external_id?: Nullable<ExternalId>;
  opponent_external_id?: Nullable<ExternalId>;
  opponent_alias_external_id?: Nullable<ExternalId>;
  player_name?: Nullable<string>;
  opponent_name?: Nullable<string>;
  team_external_id?: Nullable<ExternalId>;
  team_name?: Nullable<string>;
  opponent_team_external_id?: Nullable<ExternalId>;
  opponent_team_name?: Nullable<string>;
  starts_at?: Nullable<string>;
  skill_level?: Nullable<number>;
  opponent_skill_level?: Nullable<number>;
  points?: Nullable<number>;
  opponent_points?: Nullable<number>;
  racks_won?: Nullable<number>;
  opponent_racks_won?: Nullable<number>;
  won?: Nullable<boolean>;
}

export interface MatchEvidence<Row extends ScoreObservation = ScoreObservation> {
  status?: string;
  scores?: Row[] | null;
  player_aliases?: Record<ExternalId, ExternalId>;
}
export type EvidenceMap<Row extends ScoreObservation = ScoreObservation> = Record<ExternalId, MatchEvidence<Row>>;

export interface ScheduleSide extends IdentifiedTeam {
  name: string | null;
}

export interface ScheduleMatch {
  external_id: ExternalId;
  starts_at?: Nullable<string>;
  status?: Nullable<string>;
  scored?: Nullable<boolean>;
  week?: Nullable<number>;
  venue?: Nullable<string>;
  home?: Nullable<ScheduleSide>;
  away?: Nullable<ScheduleSide>;
  scores?: Nullable<{ home?: Nullable<number>; away?: Nullable<number> }>;
}

export interface OpponentRoster {
  name?: string | null;
  players?: RosterPlayer[];
  player_statistics?: (RosterPlayer & PlayerMatchCounts)[];
  sync_status?: string;
  synced_at?: string;
  attempted_at?: string;
}
export interface MatchHistoryDiagnostics {
  attempted_at: string;
  enabled: boolean;
  schedule_available: boolean;
  scored_matches: number;
  attempted_matches: number;
}
export type LineupPlayer = RosterPlayer & PlanningPlayer;

export interface SnapshotTeam extends NamedTeam, SessionContext {
  in_latest_sync?: boolean;
  players: RosterPlayer[];
  last_seen_at?: string;
  player_statistics?: Nullable<{ players: (RosterPlayer & PlayerMatchCounts)[]; synced_at?: string }>;
  opponent_rosters?: Record<ExternalId, OpponentRoster>;
  match_score_history?: EvidenceMap;
  match_history_diagnostics?: MatchHistoryDiagnostics;
  schedule?: Nullable<{ matches?: ScheduleMatch[]; synced_at?: string }>;
}

export interface DivisionEvidence {
  division_external_id: string;
  membership_complete: boolean;
  expected_team_count: number;
  teams: (NamedTeam & { schedule_imported: boolean })[];
  matches: ScheduleMatch[];
}

export interface LeagueSnapshot {
  sync_started_at?: string | null;
  retry_started_at?: string | null;
  division_evidence?: Record<string, DivisionEvidence>;
  source?: "apa_snapshot";
  teams: SnapshotTeam[];
  synced_at?: string | null;
  history_evidence?: EvidenceMap;
  sync_available?: boolean;
  managed_sync_available?: boolean;
  history_progress?: HistoryProgress | null;
  data_coverage?: DataCoverageResult | null;
  error?: string;
}

export interface ScoreOutcome {
  points: number;
  opponentPoints: number;
  probability: number;
}

export interface HistoricalScorePrior {
  probabilities: readonly number[];
  populationSampleSize: number;
  skillGapSampleSize: number;
  exactSkillSampleSize: number;
}

export interface ScoreDistribution {
  historicalPrior?: HistoricalScorePrior;
  priorWeight?: number;
  outcomes: ScoreOutcome[];
  sampleSize: number;
  ownSampleSize?: number;
  opponentSampleSize?: number;
  sameLevelSampleSize: number;
  directSampleSize: number;
  evidenceWeight: number;
  effectiveSampleSize: number;
  expectedPoints: number;
  expectedOpponentPoints: number;
  winProbability: number;
}

export interface PredictionOptions {
  asOf?: Nullable<number>;
  halfLifeDays?: Nullable<number>;
  priorWeight?: number;
  scorePrior?: HistoricalScorePrior | null;
  skillDistanceDecay?: Nullable<number>;
  opponentWeight?: number;
  evidenceMultipliers?: Nullable<ReadonlyMap<string, number>>;
}

// These guards retain Number.isInteger/Date.parse's existing rejection of
// missing values and allow strict narrowing across older snapshot shapes.
export function isInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value);
}

export function timestamp(value: string | null | undefined): number {
  return Date.parse(value ?? "");
}
