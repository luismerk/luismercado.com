import type { LeagueSnapshot, SnapshotTeam } from "../types/apa.ts";
import type { CoverageMatch, OpponentCoverage, SyncBatchStage } from "../types/apaSync.ts";
import { isByeMatch } from "./byeMatch";
import { timestamp } from "../types/apa.ts";

export async function snapshotRequest(options: RequestInit = {}): Promise<LeagueSnapshot> {
  const response = await fetch("/api/league-snapshot", {
    credentials: "same-origin",
    cache: "no-store",
    ...options,
    headers: { Accept: "application/json", ...options.headers },
  });
  if (response.status === 401) {
    throw new Error("Your dashboard session expired. Sign in again.");
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(result.error || "Unable to load APA data. Try again.");
  }
  return result;
}

export function opponentCoverage(teams: readonly SnapshotTeam[], now = Date.now()): OpponentCoverage {
  const entries = new Map<string, { name: string | null; ready: boolean }>();
  for (const team of teams.filter((t) => t.in_latest_sync)) {
    for (const match of team.schedule?.matches || []) {
      if (
        isByeMatch(match) ||
        !(timestamp(match.starts_at) >= now) ||
        match.status === "COMPLETED" ||
        match.scored === true
      ) {
        continue;
      }
      const other = [match.home, match.away].find((side) => side && side.external_id !== team.external_id);
      if (!other || !/^\d+$/.test(other.external_id) || String(other.name).trim().toLowerCase() === "bye") {
        continue;
      }
      const key = team.external_id + ":" + other.external_id;
      entries.set(key, { name: other.name, ready: !!team.opponent_rosters?.[other.external_id]?.players?.length });
    }
  }
  const missing = [...entries.values()].filter((entry) => !entry.ready);
  return { total: entries.size, ready: entries.size - missing.length, missing };
}

export type SyncOptions = {
  historyOnly: boolean;
  fullHistory: boolean;
  retryUnresolved: boolean;
  partialOnly: boolean;
  targetMatch: CoverageMatch | null;
  includeStats: boolean;
};

function historyParameters(options: SyncOptions, retryStartedAt: string | null, syncStartedAt: string | null) {
  if (options.targetMatch) {
    return { match_external_id: String(options.targetMatch.id) };
  }
  if (retryStartedAt) {
    return { retry_started_at: retryStartedAt, ...(options.partialOnly ? { partial_only: true } : {}) };
  }
  if (options.retryUnresolved || options.partialOnly) {
    return { retry_unresolved: true, ...(options.partialOnly ? { partial_only: true } : {}) };
  }
  return {
    ...(syncStartedAt ? { sync_started_at: syncStartedAt } : {}),
    ...(options.fullHistory ? { full_history: true } : {}),
  };
}

function syncBody(
  value: string | null,
  options: SyncOptions,
  retryStartedAt: string | null,
  syncStartedAt: string | null,
) {
  const authorization =
    value === null ? { confirmed: true, managed_authorization: true } : { confirmed: true, temporary_token: value };
  if (options.historyOnly) {
    return { ...authorization, history_only: true, ...historyParameters(options, retryStartedAt, syncStartedAt) };
  }
  return { ...authorization, include_player_stats: options.includeStats };
}

export function syncHeading(options: SyncOptions) {
  if (options.targetMatch) {
    return "Retry " + options.targetMatch.home + " vs " + options.targetMatch.away;
  }
  if (options.partialOnly) {
    return "Recover partial imports";
  }
  if (options.retryUnresolved) {
    return "Retry unresolved matches";
  }
  return options.historyOnly ? "Sync historical data" : "Sync APA data";
}

type BatchProgress = {
  batches: number;
  previousReady: number;
  stalled: number;
  attempted: number;
  recovered: number;
  failed: number;
};
type BatchDecision = { message: string; done: boolean };

function rosterProgress(result: LeagueSnapshot, progress: BatchProgress): BatchDecision {
  const coverage = opponentCoverage(result.teams || []);
  const message = "Opponent rosters: " + coverage.ready + "/" + coverage.total + " synchronized.";
  if (!coverage.missing.length) {
    return { message, done: true };
  }
  progress.stalled = coverage.ready > progress.previousReady ? 0 : progress.stalled + 1;
  progress.previousReady = coverage.ready;
  const done = progress.stalled >= 2 || progress.batches >= 12;
  return {
    done,
    message: done
      ? message + " Remaining rosters unavailable or batch limit reached; resume with Sync APA data."
      : message,
  };
}

function partialProgress(result: LeagueSnapshot, progress: BatchProgress): BatchDecision {
  const matches = result.history_progress?.batch?.matches;
  progress.attempted += matches?.requests || 0;
  progress.recovered += matches?.recovered_positions || 0;
  progress.failed += matches?.failures || 0;
  const message =
    progress.attempted +
    " attempted · " +
    progress.recovered +
    " positions recovered · " +
    progress.failed +
    " failed · " +
    (result.data_coverage?.partial_matches ?? "—") +
    " partial matches remaining.";
  if (matches?.status !== "complete_batch") {
    return { message: message + " Interrupted; resume with fresh authorization.", done: true };
  }
  if (!matches?.requests) {
    return { message: message + " Recovery pass complete. Remaining gaps may be legitimate.", done: true };
  }
  return { message: message + " Continuing…", done: false };
}

function selectedMatchMessage(matches: SyncBatchStage | undefined) {
  if (matches?.imported_matches) {
    return "Selected match processed: " + (matches.recovered_positions || 0) + " new positions.";
  }
  if (matches?.failures) {
    return "Selected match failed. See unresolved matches for the reason.";
  }
  if (matches?.deferred_matches) {
    return "Selected match has no finalized scores available.";
  }
  return "Selected match was not imported; it may already be resolved or the request was interrupted.";
}

function historyProgress(result: LeagueSnapshot, progress: BatchProgress): BatchDecision {
  const batch = result.history_progress?.batch;
  if (!batch) {
    return { message: "Import interrupted. Resume with Sync history.", done: true };
  }
  const interrupted = Object.values(batch).some((stage) => stage?.status !== "complete_batch");
  const { downstreamProgress, requests, interruption, discoveryProgress } = batchProgress(batch);
  if (interrupted && !downstreamProgress && !(interruption?.reason === "batch_time_budget" && discoveryProgress > 0)) {
    return {
      done: true,
      message: interruption
        ? "Discovery interrupted: " + interruption.reason.replaceAll("_", " ") + ". Available results retained."
        : "Some historical data could not be retrieved. Available results retained; resume with Sync history.",
    };
  }
  if (!requests) {
    return {
      done: true,
      message: result.history_progress?.failed_matches
        ? "Eligible batches processed. Failed matches remain; retry in a later sync."
        : "All currently eligible batches processed.",
    };
  }
  return {
    done: false,
    message:
      "Processed " +
      progress.batches +
      " batches. " +
      (interrupted ? "Some discovery or import requests were interrupted; continuing available work…" : "Continuing…"),
  };
}

function batchDecision(result: LeagueSnapshot, progress: BatchProgress, options: SyncOptions): BatchDecision {
  if (!options.historyOnly) {
    return rosterProgress(result, progress);
  }
  if (options.partialOnly) {
    return partialProgress(result, progress);
  }
  if (options.targetMatch) {
    return { message: selectedMatchMessage(result.history_progress?.batch?.matches), done: true };
  }
  return historyProgress(result, progress);
}

export async function runSyncBatches({
  value,
  options,
  signal,
  stopped,
  onSnapshot,
  onStatus,
  closeDialog,
}: {
  value: string | null;
  options: SyncOptions;
  signal: AbortSignal;
  stopped: () => boolean;
  onSnapshot: (snapshot: LeagueSnapshot) => void;
  onStatus: (message: string) => void;
  closeDialog: () => void;
}) {
  const progress: BatchProgress = { batches: 0, previousReady: -1, stalled: 0, attempted: 0, recovered: 0, failed: 0 };
  let syncStartedAt: string | null = null;
  let retryStartedAt: string | null = null;
  do {
    const result = await snapshotRequest({
      method: "POST",
      signal,
      headers: {
        "Content-Type": "application/json",
        "X-CSRF-Token": document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content || "",
      },
      body: JSON.stringify(syncBody(value, options, retryStartedAt, syncStartedAt)),
    });
    if (signal.aborted) {
      break;
    }
    syncStartedAt = result.sync_started_at ?? syncStartedAt;
    retryStartedAt = result.retry_started_at ?? retryStartedAt;
    onSnapshot(result);
    if (!options.historyOnly) {
      closeDialog();
    }
    progress.batches++;
    const decision = batchDecision(result, progress, options);
    onStatus(decision.message);
    if (decision.done) {
      break;
    }
    if (!stopped()) {
      await new Promise((resolve) => setTimeout(resolve, 750));
    }
  } while (!signal.aborted && !stopped() && progress.batches < 100);
  finishSync({ signal, stopped, options, progress, onStatus });
}

function batchProgress(batch: NonNullable<NonNullable<LeagueSnapshot["history_progress"]>["batch"]>) {
  const downstreamProgress =
    (batch.schedules?.imported_teams || 0) +
    (batch.matches?.imported_matches || 0) +
    (batch.matches?.deferred_matches || 0) +
    (batch.matches?.failures || 0);
  const requests = Object.values(batch).reduce((sum, stage) => sum + (stage?.requests || 0), 0);
  const interruption = batch.discovery?.interruption;
  const discoveryProgress =
    (batch.discovery?.imported_sessions || 0) + (batch.discovery?.division_recovery?.imported_teams || 0);
  return { downstreamProgress, requests, interruption, discoveryProgress };
}

function finishSync({
  signal,
  stopped,
  options,
  progress,
  onStatus,
}: {
  signal: AbortSignal;
  stopped: () => boolean;
  options: SyncOptions;
  progress: BatchProgress;
  onStatus: (message: string) => void;
}) {
  if (signal.aborted) {
    return;
  }
  if (stopped()) {
    onStatus(
      options.historyOnly ? "Paused. Imported records retained." : "Paused. Synchronized opponent rosters retained.",
    );
  } else if (options.historyOnly && progress.batches >= 100) {
    onStatus("Session batch limit reached. Resume with Sync history.");
  }
}
