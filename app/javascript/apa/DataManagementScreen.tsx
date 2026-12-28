import type { LeagueSnapshot } from "../types/apa.ts";
import type { CoverageMatch } from "../types/apaSync.ts";
import type { FormEvent } from "react";
import { snapshotRequest, opponentCoverage, runSyncBatches, syncHeading } from "./dataSync";
import { Link } from "react-router-dom";
import DataCoverage from "./DataCoverage";
import HistoryIntegrityPanel from "./HistoryIntegrityPanel";
import { useEffect, useRef, useState } from "react";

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

  const options = { historyOnly, fullHistory, retryUnresolved, partialOnly, targetMatch, includeStats };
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
      await runSyncBatches({
        value,
        options,
        signal: abort.signal,
        stopped: () => stopHistory.current,
        onSnapshot: setSnapshot,
        onStatus: setHistoryStatus,
        closeDialog,
      });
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
        <SyncStatus
          diagnostics={diagnostics}
          snapshot={snapshot}
          syncing={syncing}
          setHistoryOnly={setHistoryOnly}
          setFullHistory={setFullHistory}
          setTargetMatch={setTargetMatch}
          setPartialOnly={setPartialOnly}
          setRetryUnresolved={setRetryUnresolved}
          dialog={dialog}
          stopHistory={stopHistory}
          setHistoryStatus={setHistoryStatus}
          historyStatus={historyStatus}
        />
      )}
      {!diagnostics && snapshot?.sync_available && (
        <HistoricalImport
          syncing={syncing}
          setHistoryOnly={setHistoryOnly}
          setTargetMatch={setTargetMatch}
          setPartialOnly={setPartialOnly}
          setRetryUnresolved={setRetryUnresolved}
          dialog={dialog}
          snapshot={snapshot}
        />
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
      {diagnostics && snapshot && <LatestImportDetails snapshot={snapshot} />}
      {diagnostics && <HistoryIntegrityPanel />}
      {snapshot?.sync_available && (
        <SyncAuthorizationDialog
          dialog={dialog}
          syncing={syncing}
          closeDialog={closeDialog}
          options={options}
          historyOnly={historyOnly}
          targetMatch={targetMatch}
          retryUnresolved={retryUnresolved}
          partialOnly={partialOnly}
          sync={sync}
          tokenField={tokenField}
          fullHistory={fullHistory}
          setFullHistory={setFullHistory}
          includeStats={includeStats}
          setIncludeStats={setIncludeStats}
        />
      )}
    </>
  );
}

function SyncStatus({
  diagnostics,
  snapshot,
  syncing,
  setHistoryOnly,
  setFullHistory,
  setTargetMatch,
  setPartialOnly,
  setRetryUnresolved,
  dialog,
  stopHistory,
  setHistoryStatus,
  historyStatus,
}: {
  diagnostics: boolean;
  snapshot: LeagueSnapshot | null;
  syncing: boolean;
  setHistoryOnly: import("react").Dispatch<import("react").SetStateAction<boolean>>;
  setFullHistory: import("react").Dispatch<import("react").SetStateAction<boolean>>;
  setTargetMatch: import("react").Dispatch<import("react").SetStateAction<CoverageMatch | null>>;
  setPartialOnly: import("react").Dispatch<import("react").SetStateAction<boolean>>;
  setRetryUnresolved: import("react").Dispatch<import("react").SetStateAction<boolean>>;
  dialog: import("react").RefObject<HTMLDialogElement | null>;
  stopHistory: import("react").RefObject<boolean>;
  setHistoryStatus: import("react").Dispatch<import("react").SetStateAction<string>>;
  historyStatus: string;
}) {
  return (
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
  );
}

function HistoricalImport({
  syncing,
  setHistoryOnly,
  setTargetMatch,
  setPartialOnly,
  setRetryUnresolved,
  dialog,
  snapshot,
}: {
  syncing: boolean;
  setHistoryOnly: import("react").Dispatch<import("react").SetStateAction<boolean>>;
  setTargetMatch: import("react").Dispatch<import("react").SetStateAction<CoverageMatch | null>>;
  setPartialOnly: import("react").Dispatch<import("react").SetStateAction<boolean>>;
  setRetryUnresolved: import("react").Dispatch<import("react").SetStateAction<boolean>>;
  dialog: import("react").RefObject<HTMLDialogElement | null>;
  snapshot: LeagueSnapshot;
}) {
  return (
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
        Imports five years of teammate history and verified divisions in bounded batches. Previously imported records
        from other leagues remain available for analytics. Keep this page open until synchronization finishes.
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
  );
}

function LatestImportDetails({ snapshot }: { snapshot: LeagueSnapshot }) {
  return (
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
  );
}

function SyncAuthorizationDialog({
  dialog,
  syncing,
  closeDialog,
  options,
  historyOnly,
  targetMatch,
  retryUnresolved,
  partialOnly,
  sync,
  tokenField,
  fullHistory,
  setFullHistory,
  includeStats,
  setIncludeStats,
}: {
  dialog: import("react").RefObject<HTMLDialogElement | null>;
  syncing: boolean;
  closeDialog: () => void;
  options: {
    historyOnly: boolean;
    fullHistory: boolean;
    retryUnresolved: boolean;
    partialOnly: boolean;
    targetMatch: CoverageMatch | null;
    includeStats: boolean;
  };
  historyOnly: boolean;
  targetMatch: CoverageMatch | null;
  retryUnresolved: boolean;
  partialOnly: boolean;
  sync: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  tokenField: import("react").RefObject<HTMLInputElement | null>;
  fullHistory: boolean;
  setFullHistory: import("react").Dispatch<import("react").SetStateAction<boolean>>;
  includeStats: boolean;
  setIncludeStats: import("react").Dispatch<import("react").SetStateAction<boolean>>;
}) {
  return (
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
        <h2 id="sync-heading">{syncHeading(options)}</h2>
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
          Enter the authorization value from your own APA account. Submitting confirms authorized read-only access and
          retention of your team and roster data. The token is not saved.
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
                Imports team-roster statistics and experimental individual score history if supported. If APA rejects
                the expanded query, previously synchronized data is preserved.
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
  );
}
