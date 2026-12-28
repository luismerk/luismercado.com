import type { LeagueSnapshot, SnapshotTeam } from "../types/apa.ts";
import type { CoverageMatch, OpponentCoverage } from "../types/apaSync.ts";
import type { FormEvent } from "react";
import { timestamp } from "../types/apa.ts";
import { Link } from "react-router-dom";
import DataCoverage from "./DataCoverage";
import HistoryIntegrityPanel from "./HistoryIntegrityPanel";
import { useEffect, useRef, useState } from "react";

async function snapshotRequest(options: RequestInit = {}): Promise<LeagueSnapshot> {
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

function opponentCoverage(teams: readonly SnapshotTeam[], now = Date.now()): OpponentCoverage {
  const entries = new Map<string, { name: string | null; ready: boolean }>();
  for (const team of teams.filter((t) => t.in_latest_sync)) {
    for (const match of team.schedule?.matches || []) {
      if (!(timestamp(match.starts_at) >= now) || match.status === "COMPLETED" || match.scored === true) {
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

export default function DataManagementScreen({ diagnostics = false }) {
  const [snapshot, setSnapshot] = useState<LeagueSnapshot | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [historyOnly, setHistoryOnly] = useState(false);
  const [fullHistory, setFullHistory] = useState(false);
  const [retryUnresolved, setRetryUnresolved] = useState(false);
  const [partialOnly, setPartialOnly] = useState(false);
  const [targetMatch, setTargetMatch] = useState<CoverageMatch | null>(null);
  const [historyStatus, setHistoryStatus] = useState("");
  const stopHistory = useRef(false);
  const [includeStats, setIncludeStats] = useState(false);
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const tokenField = useRef<HTMLInputElement>(null);
  const activeRequest = useRef<AbortController | null>(null);

  useEffect(() => {
    const abort = new AbortController();
    snapshotRequest({ signal: abort.signal })
      .then((result) => {
        if (!abort.signal.aborted) {
          setSnapshot(result);
        }
      })
      .catch((failure) => {
        if (!abort.signal.aborted) {
          setError(failure.message);
        }
      });
    return () => {
      abort.abort();
      activeRequest.current?.abort();
    };
  }, []);

  const teams = snapshot?.teams || [];
  const coverage = opponentCoverage(teams);

  function closeDialog() {
    if (tokenField.current) {
      tokenField.current.value = "";
    }
    dialog.current?.close();
  }

  async function sync(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (activeRequest.current) {
      return;
    }
    const value = tokenField.current?.value;
    if (!value || !tokenField.current) {
      return;
    }
    tokenField.current.value = "";
    const abort = new AbortController();
    activeRequest.current = abort;
    setSyncing(true);
    setError("");
    stopHistory.current = false;
    setHistoryStatus("");
    if (historyOnly) {
      closeDialog();
    }
    try {
      let batches = 0;
      let previousReady = -1;
      let stalled = 0;
      let attempted = 0;
      let recovered = 0;
      let failed = 0;
      const retryStartedAt = retryUnresolved || partialOnly ? new Date().toISOString() : null;
      do {
        const result = await snapshotRequest({
          method: "POST",
          signal: abort.signal,
          headers: {
            "Content-Type": "application/json",
            "X-CSRF-Token": document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content || "",
          },
          body: JSON.stringify(
            historyOnly
              ? {
                  confirmed: true,
                  temporary_token: value,
                  history_only: true,
                  ...(!targetMatch && !retryStartedAt && fullHistory ? { full_history: true } : {}),
                  ...(targetMatch
                    ? { match_external_id: String(targetMatch.id) }
                    : retryStartedAt
                      ? { retry_started_at: retryStartedAt, ...(partialOnly ? { partial_only: true } : {}) }
                      : {}),
                }
              : { confirmed: true, temporary_token: value, include_player_stats: includeStats },
          ),
        });
        if (!abort.signal.aborted) {
          setSnapshot(result);
          if (!historyOnly) {
            closeDialog();
            batches++;
            const progress = opponentCoverage(result.teams || []);
            setHistoryStatus("Opponent rosters: " + progress.ready + "/" + progress.total + " synchronized.");
            if (!progress.missing.length) {
              break;
            }
            stalled = progress.ready > previousReady ? 0 : stalled + 1;
            previousReady = progress.ready;
            if (stalled >= 2 || batches >= 12) {
              setHistoryStatus(
                "Opponent rosters: " +
                  progress.ready +
                  "/" +
                  progress.total +
                  " synchronized. Remaining rosters unavailable or batch limit reached; resume with Sync APA data.",
              );
              break;
            }
            if (!stopHistory.current) {
              await new Promise((resolve) => setTimeout(resolve, 750));
            }
            continue;
          }
          batches += 1;
          const batch = result.history_progress?.batch;
          if (partialOnly) {
            const m = batch?.matches;
            attempted += m?.requests || 0;
            recovered += m?.recovered_positions || 0;
            failed += m?.failures || 0;
            const progress =
              attempted +
              " attempted · " +
              recovered +
              " positions recovered · " +
              failed +
              " failed · " +
              (result.data_coverage?.partial_matches ?? "—") +
              " partial matches remaining.";
            const interrupted = m?.status !== "complete_batch";
            setHistoryStatus(
              progress +
                (interrupted
                  ? " Interrupted; resume with fresh authorization."
                  : !m?.requests
                    ? " Recovery pass complete. Remaining gaps may be legitimate."
                    : " Continuing…"),
            );
            if (interrupted || !m?.requests) {
              break;
            }
            if (!stopHistory.current) {
              await new Promise((resolve) => setTimeout(resolve, 750));
            }
            continue;
          }
          if (targetMatch) {
            const m = batch?.matches;
            setHistoryStatus(
              m?.imported_matches
                ? "Selected match processed: " + (m.recovered_positions || 0) + " new positions."
                : m?.failures
                  ? "Selected match failed. See unresolved matches for the reason."
                  : m?.deferred_matches
                    ? "Selected match has no finalized scores available."
                    : "Selected match was not imported; it may already be resolved or the request was interrupted.",
            );
            break;
          }
          if (!batch) {
            setHistoryStatus("Import interrupted. Resume with Sync history.");
            break;
          }
          const interrupted = Object.values(batch).some((stage) => stage?.status !== "complete_batch");
          const downstreamProgress =
            (batch.schedules?.imported_teams || 0) +
            (batch.matches?.imported_matches || 0) +
            (batch.matches?.deferred_matches || 0) +
            (batch.matches?.failures || 0);
          const requests = Object.values(batch).reduce((sum, stage) => sum + (stage?.requests || 0), 0);
          const interruption = batch.discovery?.interruption;
          const discoveryProgress =
            (batch.discovery?.imported_sessions || 0) + (batch.discovery?.division_recovery?.imported_teams || 0);
          if (
            interrupted &&
            !downstreamProgress &&
            !(interruption?.reason === "batch_time_budget" && discoveryProgress > 0)
          ) {
            setHistoryStatus(
              interruption
                ? "Discovery interrupted: " + interruption.reason.replaceAll("_", " ") + ". Available results retained."
                : "Some historical data could not be retrieved. Available results retained; resume with Sync history.",
            );
            break;
          }
          if (!requests) {
            setHistoryStatus(
              result.history_progress?.failed_matches
                ? "Eligible batches processed. Failed matches remain; retry in a later sync."
                : "All currently eligible batches processed.",
            );
            break;
          }
          setHistoryStatus(
            "Processed " +
              batches +
              " batches. " +
              (interrupted
                ? "Some discovery or import requests were interrupted; continuing available work…"
                : "Continuing…"),
          );
          if (!stopHistory.current) {
            await new Promise((resolve) => setTimeout(resolve, 750));
          }
        }
      } while (!abort.signal.aborted && !stopHistory.current && batches < 100);
      if (!historyOnly && stopHistory.current && !abort.signal.aborted) {
        setHistoryStatus("Paused. Synchronized opponent rosters retained.");
      }
      if (historyOnly && !abort.signal.aborted) {
        if (stopHistory.current) {
          setHistoryStatus("Paused. Imported records retained.");
        } else if (batches >= 100) {
          setHistoryStatus("Session batch limit reached. Resume with Sync history.");
        }
      }
    } catch (failure) {
      if (!abort.signal.aborted) {
        setError(failure instanceof Error ? failure.message : String(failure));
        closeDialog();
      }
    } finally {
      activeRequest.current = null;
      if (!abort.signal.aborted) {
        setSyncing(false);
      }
    }
  }

  return (
    <>
      <header className="apa-team-title">
        <h1>{diagnostics ? "Diagnostics" : "Data Management"}</h1>
        <p className="apa-muted">
          {diagnostics
            ? "Inspect historical evidence and recover missing records."
            : "Synchronize APA teams and historical results."}
        </p>
      </header>
      {!snapshot && !error && <p role="status">Loading APA data…</p>}
      {error && (
        <p className="apa-error" role="alert">
          {error}
        </p>
      )}
      {(!diagnostics || syncing || historyStatus) && (
        <section className="apa-card">
          {!diagnostics && (
            <>
              <h2>APA synchronization</h2>
              {snapshot?.synced_at && <p>Last successful sync: {new Date(snapshot.synced_at).toLocaleString()}</p>}
              {snapshot?.sync_available && (
                <button
                  disabled={syncing}
                  onClick={() => {
                    setHistoryOnly(false);
                    setFullHistory(false);
                    setTargetMatch(null);
                    setPartialOnly(false);
                    setRetryUnresolved(false);
                    dialog.current?.showModal();
                  }}
                >
                  Sync APA data
                </button>
              )}
            </>
          )}
          {syncing && (
            <button
              type="button"
              onClick={() => {
                stopHistory.current = true;
                setHistoryStatus("Pausing after current batch…");
              }}
            >
              Stop after current batch
            </button>
          )}
          {historyStatus && <p role="status">{historyStatus}</p>}
        </section>
      )}
      {!diagnostics && snapshot?.sync_available && (
        <section className="apa-card apa-team-import">
          <div className="apa-roster-heading">
            <h2>Historical import</h2>
            <button
              disabled={syncing}
              onClick={() => {
                setHistoryOnly(true);
                setTargetMatch(null);
                setPartialOnly(false);
                setRetryUnresolved(false);
                dialog.current?.showModal();
              }}
            >
              Sync history
            </button>
          </div>
          <p className="apa-muted">
            Imports five years of teammate history and verified divisions in bounded batches. Previously imported
            records from other leagues remain available for analytics. Keep this page open until synchronization
            finishes.
          </p>
          <div className="apa-team-summary">
            {(
              [
                ["Players", "players"],
                ["Sessions", "sessions"],
                ["Schedules", "schedules_imported"],
                ["Team matches", "team_matches"],
                ["Scored matches", "scored_matches"],
                ["Failed matches", "failed_matches"],
                ["Individual matches", "individual_matches"],
              ] as const
            ).map(([label, key]) => (
              <div key={key}>
                <small>{label}</small>
                <strong>{snapshot.history_progress?.[key] ?? 0}</strong>
              </div>
            ))}
          </div>
          <p>
            <Link to="/diagnostics">View data coverage and troubleshoot imports</Link>
          </p>
        </section>
      )}
      {diagnostics && snapshot && (
        <DataCoverage
          snapshot={snapshot}
          coverage={coverage}
          syncing={syncing}
          onTeams={() => {
            setHistoryOnly(false);
            setTargetMatch(null);
            setPartialOnly(false);
            setRetryUnresolved(false);
            dialog.current?.showModal();
          }}
          onHistory={() => {
            setHistoryOnly(true);
            setTargetMatch(null);
            setPartialOnly(false);
            setRetryUnresolved(false);
            dialog.current?.showModal();
          }}
          onMatch={(match) => {
            setHistoryOnly(true);
            setPartialOnly(false);
            setRetryUnresolved(false);
            setTargetMatch(match);
            dialog.current?.showModal();
          }}
          onPartial={() => {
            setHistoryOnly(true);
            setTargetMatch(null);
            setRetryUnresolved(false);
            setPartialOnly(true);
            dialog.current?.showModal();
          }}
          onRetry={() => {
            setHistoryOnly(true);
            setTargetMatch(null);
            setPartialOnly(false);
            setRetryUnresolved(true);
            dialog.current?.showModal();
          }}
        />
      )}
      {diagnostics && snapshot && (
        <details className="apa-card">
          <summary>Latest import details</summary>{" "}
          {Object.keys(snapshot.history_progress?.failure_reasons || {}).length > 0 && (
            <p className="apa-muted">
              Import failures:{" "}
              {Object.entries(snapshot.history_progress?.failure_reasons ?? {})
                .map(([reason, count]) => reason.replaceAll("_", " ") + ": " + count)
                .join(" · ")}
            </p>
          )}
          {snapshot.history_progress?.batch?.discovery?.interruption &&
            (() => {
              const issue = snapshot.history_progress.batch.discovery.interruption;
              return (
                <div role="status" className="apa-sync-status">
                  <strong>Discovery interruption: {issue.reason.replaceAll("_", " ")}</strong>
                  <p className="apa-muted">
                    {[
                      issue.stage?.replaceAll("_", " "),
                      issue.operation,
                      issue.player_name,
                      issue.alias_external_id && "Alias " + issue.alias_external_id,
                      issue.session_name,
                      issue.team_id && "Team " + issue.team_id,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                    .{" "}
                    {issue.retryable
                      ? "May be retried later."
                      : "Requires investigation or fresh authorization before retrying."}
                  </p>
                </div>
              );
            })()}
          {snapshot.history_progress?.batch && (
            <p role="status" className="apa-muted">
              Latest batch:{" "}
              {Object.entries(snapshot.history_progress.batch)
                .filter(([, result]) => result != null)
                .map(
                  ([stage, result]) =>
                    stage +
                    ": " +
                    result?.status.replaceAll("_", " ") +
                    " (" +
                    result?.requests +
                    " requests" +
                    (result?.failures == null ? "" : ", " + result.failures + " failed") +
                    (result?.eligible_matches == null ? "" : ", " + result.eligible_matches + " eligible") +
                    ")",
                )
                .join(" · ")}
            </p>
          )}
        </details>
      )}
      {diagnostics && <HistoryIntegrityPanel />}
      {snapshot?.sync_available && (
        <dialog
          ref={dialog}
          className="apa-authorization-dialog"
          aria-labelledby="sync-heading"
          onCancel={(event) => {
            event.preventDefault();
            if (!syncing) {
              closeDialog();
            }
          }}
        >
          <section className="apa-card">
            <h2 id="sync-heading">
              {targetMatch
                ? "Retry " + targetMatch.home + " vs " + targetMatch.away
                : partialOnly
                  ? "Recover partial imports"
                  : retryUnresolved
                    ? "Retry unresolved matches"
                    : historyOnly
                      ? "Sync historical data"
                      : "Sync APA data"}
            </h2>
            {historyOnly && !targetMatch && !retryUnresolved && !partialOnly && (
              <p className="apa-muted">
                Routine synchronization covers the last five years. Older imported records are retained.
              </p>
            )}
            {partialOnly && (
              <p className="apa-muted">
                Retry partial matches from the last five years once per pass. Existing scores are preserved; missing
                positions are not invented.
              </p>
            )}
            <p>
              Enter the authorization value from your own APA account. Submitting confirms authorized read-only access
              and retention of your team and roster data. The token is not saved.
            </p>
            <form className="apa-roster-form" onSubmit={sync} autoComplete="off">
              <fieldset disabled={syncing}>
                <label htmlFor="sync-token">APA authorization token</label>
                <input
                  id="sync-token"
                  ref={tokenField}
                  type="password"
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={8192}
                  required
                />
                {historyOnly && !targetMatch && !retryUnresolved && !partialOnly && (
                  <label className="apa-confirm">
                    <input
                      type="checkbox"
                      checked={fullHistory}
                      onChange={(event) => setFullHistory(event.target.checked)}
                    />{" "}
                    Full career history (finish initial import)
                  </label>
                )}
                {!historyOnly && (
                  <label className="apa-confirm">
                    <input
                      type="checkbox"
                      checked={includeStats}
                      onChange={(event) => setIncludeStats(event.target.checked)}
                    />{" "}
                    Include player match statistics (experimental)
                  </label>
                )}
                {!historyOnly && includeStats && (
                  <p className="apa-muted">
                    Imports team-roster statistics and experimental individual score history if supported. If APA
                    rejects the expanded query, previously synchronized data is preserved.
                  </p>
                )}
                <div className="apa-roster-actions">
                  <button type="submit">{syncing ? "Syncing…" : "Sync now"}</button>
                  <button type="button" className="apa-secondary" onClick={closeDialog}>
                    Cancel
                  </button>
                </div>
              </fieldset>
            </form>
            {syncing && (
              <p role="status">
                {historyOnly
                  ? "Importing historical data. Keep this page open."
                  : "Retrieving your teams and rosters. Keep this page open."}
              </p>
            )}
          </section>
        </dialog>
      )}
    </>
  );
}
