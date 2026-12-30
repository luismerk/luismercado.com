import type { LeagueSnapshot } from "../types/apa.ts";
import type { CoverageMatch } from "../types/apaSync.ts";
import type { FormEvent } from "react";
import { snapshotRequest, opponentCoverage, runSyncBatches } from "./dataSync";
import DataCoverage from "./DataCoverage";
import HistoryIntegrityPanel from "./HistoryIntegrityPanel";
import { useEffect, useRef, useState } from "react";
import { SyncStatus, HistoricalImport, LatestImportDetails, SyncAuthorizationDialog } from "./SyncPanels";

export default function DataManagementScreen({ diagnostics = false }) {
  const state = useSyncState();
  const { snapshot, error, syncing, historyStatus } = state;
  const { closeDialog, sync } = syncActions(state);
  const showSync = !diagnostics || syncing || historyStatus;
  return (
    <>
      <DataManagementHeader diagnostics={diagnostics} snapshot={snapshot} error={error} />
      {showSync && <SyncStatus {...state} diagnostics={diagnostics} />}
      {!diagnostics && snapshot?.sync_available && <HistoricalImport {...state} snapshot={snapshot} />}
      {diagnostics && <DataDiagnostics state={state} />}
      {diagnostics && <HistoryIntegrityPanel />}
      {snapshot?.sync_available && <SyncAuthorizationDialog {...state} closeDialog={closeDialog} sync={sync} />}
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

function syncActions(state: ReturnType<typeof useSyncState>) {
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
  } = state;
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
    const managed =
      state.snapshot?.managed_sync_available && new FormData(event.currentTarget).has("managed_authorization");
    const value = managed ? null : tokenField.current?.value;
    if (value === undefined || value === "") {
      return;
    }
    if (tokenField.current) {
      tokenField.current.value = "";
    }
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

  return { closeDialog, sync };
}

function importActions(state: ReturnType<typeof useSyncState>) {
  const openImport = (
    historyOnly: boolean,
    options: { match?: CoverageMatch; partial?: boolean; retry?: boolean } = {},
  ) => {
    state.setHistoryOnly(historyOnly);
    state.setTargetMatch(options.match ?? null);
    state.setPartialOnly(options.partial ?? false);
    state.setRetryUnresolved(options.retry ?? false);
    state.dialog.current?.showModal();
  };
  return openImport;
}

function DataDiagnostics({ state }: { state: ReturnType<typeof useSyncState> }) {
  const { snapshot, syncing } = state;
  const openImport = importActions(state);
  return (
    <>
      {snapshot && (
        <DataCoverage
          snapshot={snapshot}
          coverage={state.coverage}
          syncing={syncing}
          onTeams={() => openImport(false)}
          onHistory={() => openImport(true)}
          onMatch={(match) => openImport(true, { match })}
          onPartial={() => openImport(true, { partial: true })}
          onRetry={() => openImport(true, { retry: true })}
        />
      )}
      {snapshot && <LatestImportDetails snapshot={snapshot} />}
    </>
  );
}

function DataManagementHeader({
  diagnostics,
  snapshot,
  error,
}: {
  diagnostics: boolean;
  snapshot: LeagueSnapshot | null;
  error: string;
}) {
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
    </>
  );
}
