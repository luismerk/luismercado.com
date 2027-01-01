export interface CoverageMatch {
  id: string;
  home: string;
  away: string;
  session: string;
  starts_at: string | null;
  failure: string | null;
  attempted_at: string | null;
  imported_positions?: number;
}
export interface PlayerHistoryCoverage {
  alias_external_id: string;
  name: string;
  skill_level: number | null;
  imported_matches: number;
  current_skill_matches: number | null;
  eligible_matches: number;
  eligible_current_skill_matches: number | null;
  earliest: string | null;
  latest: string | null;
  discovery_checked: boolean;
  pending_sessions: number | null;
  missing_schedules: number;
  pending_team_matches: number;
  official_matches: number | null;
}
export interface DataCoverageResult {
  player_coverage?: PlayerHistoryCoverage[];
  bye_matches: number;
  forfeit_only_matches?: number;
  eligible_matches: number;
  imported_matches: number;
  pending_matches: number;
  partial_matches: number;
  sessions: { id: string; name: string; eligible: number; imported: number; failed: number }[];
  missing_schedules: { id: string; name: string; session: string }[];
  partial_details?: CoverageMatch[];
  unresolved_matches: CoverageMatch[];
}
export interface OpponentCoverage {
  total: number;
  ready: number;
  missing: { name: string | null; ready: boolean }[];
}
export interface SyncInterruption {
  reason: string;
  stage?: string;
  operation?: string;
  player_name?: string;
  alias_external_id?: string;
  session_name?: string;
  team_id?: string;
  retryable?: boolean;
}
export interface SyncBatchStage {
  status: string;
  requests: number;
  failures?: number;
  eligible_matches?: number;
  imported_teams?: number;
  imported_matches?: number;
  deferred_matches?: number;
  recovered_positions?: number;
  imported_sessions?: number;
  division_recovery?: { imported_teams?: number };
  interruption?: SyncInterruption;
}
export interface HistoryProgress {
  players: number;
  sessions: number;
  teams: number;
  schedules_imported: number;
  team_matches: number;
  failed_matches: number;
  scored_matches: number;
  individual_matches: number;
  failure_reasons: Record<string, number>;
  batch?: { discovery?: SyncBatchStage; schedules?: SyncBatchStage; matches?: SyncBatchStage };
}
