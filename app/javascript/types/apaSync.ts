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
export interface DataCoverageResult {
  bye_matches: number;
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
