import type { EvidenceMap, RosterPlayer, SnapshotTeam, HistoryTeam, ScoreObservation } from "./apa.ts";
import type { evaluateSnapshot } from "../apa/backtestEvidence.ts";
import type { optimizeModels } from "../apa/modelOptimization.ts";

export type Evaluation = NonNullable<ReturnType<typeof evaluateSnapshot>>;
export type EvaluatedModel = Evaluation["models"][number];
export type Optimization = NonNullable<ReturnType<typeof optimizeModels<EvaluatedModel>>>;
export type PeriodMetrics = EvaluatedModel["test"];
export type DatasetCoverage = Record<string, number>;
export interface ProspectiveForecastReport {
  enabled: boolean;
  total: number;
  forecasts: {
    id: number;
    team_external_id: string;
    opponent_team_external_id: string;
    match_external_id: string;
    captured_at: string;
    scheduled_start_at: string;
    model_version: string;
    strategy: string;
    lineup_approach: string;
    allow_conditional: boolean;
    win_probability: number;
    tie_probability: number;
    loss_probability: number;
  }[];
}
export interface PredictionDataset {
  prospective_forecasts?: ProspectiveForecastReport;
  coverage: DatasetCoverage;
  focused_coverage?: DatasetCoverage;
  history_evidence: EvidenceMap;
  focused_history_evidence?: EvidenceMap;
  roster: Pick<SnapshotTeam, "name" | "players">[];
  stored_players: RosterPlayer[];
  error?: string;
}
export interface TemporalRow {
  id: string;
  home: string;
  away: string;
  session: string;
  session_id: string;
  starts_at: string | null;
  imported_at: string | null;
  positions: number;
  failure: string | null;
}
export interface TemporalAudit {
  counts: Record<string, number>;
  repeated_match_ids: TemporalRow[][];
  identical_score_groups: TemporalRow[][];
  future_scored: TemporalRow[];
  future_session_scored: TemporalRow[];
  imported_before_start: TemporalRow[];
  failed_matches: TemporalRow[];
}
interface PartialMatch {
  id: string;
  home: string;
  away: string;
  missing_positions: number[];
}
export interface IntegrityAudit extends Record<
  | "players"
  | "team_matches"
  | "individual_matches"
  | "valid_matches"
  | "invalid_matches"
  | "invalid_scores"
  | "invalid_skills"
  | "invalid_positions"
  | "identity_conflicts"
  | "missing_dates"
  | "imported_team_matches"
  | "partial_imports",
  number
> {
  error?: string;
  completeness?: { counts: Record<string, number>; failures: Record<string, number>; partial_matches: PartialMatch[] };
  reconciliation?: {
    counts: Record<string, number>;
    bonus_counts?: Record<string, number>;
    difference_distribution: { scope: string; home: number; away: number; count: number }[];
    discrepancy_count: number;
    discrepancies: (PartialMatch & { stored: (number | null)[]; individual: number[]; bonus_status?: string })[];
  };
  temporal?: TemporalAudit;
}
export interface HistoryDirectoryTeam extends HistoryTeam {
  session_external_id: string;
  session_name: string;
  session_year: number;
  schedule_imported: boolean;
  session_completed?: boolean;
  in_my_divisions?: boolean;
}
export interface HistoricalMatch {
  external_id: string;
  starts_at: string | null;
  week: number | null;
  opponent_name: string;
  opponent_external_id: string;
  points: number | null;
  opponent_points: number | null;
  home: boolean;
  individual_scores_imported: boolean;
}
export interface HistoricalPlayer {
  name: string;
  alias_external_id: string;
  played: number;
  wins: number;
  points: number;
}
export interface HistoricalTeamProfile extends HistoryDirectoryTeam {
  players: HistoricalPlayer[];
  matches: HistoricalMatch[];
  individual_results: Record<string, (Omit<ScoreObservation, "external_id"> & { match_position: number })[]>;
  error?: string;
}
export interface PlayerMembership {
  team_name: string;
  team_external_id: string;
  session_name: string;
  session_external_id: string;
  session_year: number;
}
export type SkillLevelSource = "roster" | "history" | "unknown";
export interface DirectoryPlayer extends HistoricalPlayer {
  skill_level_source?: SkillLevelSource;
  skill_level: number | null;
  memberships: PlayerMembership[];
}
export interface PlayerProfile {
  skill_level?: number | null;
  skill_level_source?: SkillLevelSource;
  name: string;
  alias_external_id: string;
  memberships: PlayerMembership[];
  scores: ScoreObservation[];
  error?: string;
}
export interface LegacySessionResult {
  id: number;
  season: string;
  year: number;
  source?: string;
  session_points: number | null;
  matches_played: number | null;
  matches_won: number | null;
  matches_lost: number | null;
  matches_tied: number | null;
  win_rate: number | null;
  division_rank: number | null;
}
export interface LegacyHistoryTeam {
  id: number;
  name: string;
  sessions: LegacySessionResult[];
}
