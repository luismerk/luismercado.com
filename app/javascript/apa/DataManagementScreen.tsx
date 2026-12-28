import type { LeagueSnapshot } from "../types/apa.ts";
import type { CoverageMatch } from "../types/apaSync.ts";
import type { FormEvent } from "react";
import { snapshotRequest, opponentCoverage, runSyncBatches } from "./dataSync";
import DataCoverage from "./DataCoverage";
import HistoryIntegrityPanel from "./HistoryIntegrityPanel";
import { useEffect, useRef, useState } from "react";
import { SyncStatus, HistoricalImport, LatestImportDetails, SyncAuthorizationDialog } from "./SyncPanels";

export default function DataManagementScreen({ diagnostics = false }) {
  const {
    tokenField,
    dialog,
    activeRequest,
    setSyncing,
    setError,
    stopHistory,
    setHistoryStatus,
    historyOnly,
    options,
    setSnapshot,
    snapshot,
    error,
    syncing,
    historyStatus,
    setHistoryOnly,
    setFullHistory,
    setTargetMatch,
    setPartialOnly,
    setRetryUnresolved,
    coverage,
    targetMatch,
    retryUnresolved,
    partialOnly,
    fullHistory,
    includeStats,
    setIncludeStats,
  } = useSyncState();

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

function useSyncState() {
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
  return {
    tokenField,
    dialog,
    activeRequest,
    setSyncing,
    setError,
    stopHistory,
    setHistoryStatus,
    historyOnly,
    options,
    setSnapshot,
    snapshot,
    error,
    syncing,
    historyStatus,
    setHistoryOnly,
    setFullHistory,
    setTargetMatch,
    setPartialOnly,
    setRetryUnresolved,
    coverage,
    targetMatch,
    retryUnresolved,
    partialOnly,
    fullHistory,
    includeStats,
    setIncludeStats,
  };
}
