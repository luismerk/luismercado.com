import { Link } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import TeamSelect from "./TeamSelect";
import { useSnapshotTeam } from "./useSnapshotTeam";

async function snapshotRequest(options = {}) {
  const response = await fetch("/api/league-snapshot", {
    credentials: "same-origin", cache: "no-store", ...options,
    headers: { Accept: "application/json", ...options.headers }
  });
  if (response.status === 401) throw new Error("Your dashboard session expired. Sign in again.");
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || "Unable to load APA data. Try again.");
  return result;
}

export default function TeamScreen() {
  const [diagnostics, setDiagnostics] = useState(null);
  const [diagnosing, setDiagnosing] = useState(false);
  async function runDiagnostics(event) {
    event.preventDefault();
    const field = event.currentTarget.elements.namedItem("diagnostic_token");
    const token = field.value;
    field.value = "";
    setDiagnosing(true);
    setDiagnostics(null);
    try {
      const response = await fetch("/api/diagnostics", {
        method: "POST", credentials: "same-origin", cache: "no-store",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": document.querySelector('meta[name="csrf-token"]')?.content || "" },
        body: JSON.stringify({ confirmed: true, temporary_token: token })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Diagnostics failed.");
      setDiagnostics(result);
    } catch (error) {
      setDiagnostics({ error: error.message });
    } finally { setDiagnosing(false); }
  }
  const [snapshot, setSnapshot] = useState(null);
  const [syncing, setSyncing] = useState(false);
  const [historyOnly, setHistoryOnly] = useState(false);
  const [retryUnresolved, setRetryUnresolved] = useState(false);
  const [historyStatus, setHistoryStatus] = useState("");
  const stopHistory = useRef(false);
  const [includeStats, setIncludeStats] = useState(false);
  const [error, setError] = useState("");
  const dialog = useRef(null);
  const tokenField = useRef(null);
  const activeRequest = useRef(null);

  useEffect(() => {
    const abort = new AbortController();
    snapshotRequest({ signal: abort.signal })
      .then(result => { if (!abort.signal.aborted) setSnapshot(result); })
      .catch(failure => { if (!abort.signal.aborted) setError(failure.message); });
    return () => {
      abort.abort();
      activeRequest.current?.abort();
    };
  }, []);

  const teams = snapshot?.teams || [];
  const [selected, setSelectedId] = useSnapshotTeam(teams);

  const roster = selected?.players || [];
  const levels = roster.map(player => player.skill_level).filter(level => Number.isInteger(level) && level >= 2 && level <= 7);
  const counts = new Map((selected?.player_statistics?.players || []).filter(player => player.external_id).map(player => [player.external_id, player]));

  function closeDialog() {
    if (tokenField.current) tokenField.current.value = "";
    dialog.current?.close();
  }

  async function sync(event) {
    event.preventDefault();
    if (activeRequest.current) return;
    const value = tokenField.current?.value;
    if (!value) return;
    tokenField.current.value = "";
    const abort = new AbortController();
    activeRequest.current = abort;
    setSyncing(true);
    setError("");
    stopHistory.current = false;
    setHistoryStatus("");
    if (historyOnly) closeDialog();
    try {
      let batches = 0;
      const retryStartedAt = retryUnresolved ? new Date().toISOString() : null;
      do {
      const result = await snapshotRequest({
        method: "POST", signal: abort.signal,
        headers: { "Content-Type": "application/json", "X-CSRF-Token": document.querySelector('meta[name="csrf-token"]')?.content || "" },
        body: JSON.stringify(historyOnly ? { confirmed: true, temporary_token: value, history_only: true, ...(retryStartedAt ? { retry_started_at: retryStartedAt } : {}) } : { confirmed: true, temporary_token: value, include_player_stats: includeStats })
      });
      if (!abort.signal.aborted) {
        setSnapshot(result);
        if (!historyOnly) { closeDialog(); break; }
        batches += 1;
        const batch = result.history_progress?.batch;
        if (!batch) {
          setHistoryStatus("Import interrupted. Resume with Sync history.");
          break;
        }
        const interrupted = Object.values(batch).some(stage => stage.status !== "complete_batch");
        const downstreamProgress = (batch.schedules?.imported_teams || 0) + (batch.matches?.imported_matches || 0) + (batch.matches?.deferred_matches || 0) + (batch.matches?.failures || 0);
        const requests = Object.values(batch).reduce((sum, stage) => sum + (stage.requests || 0), 0);
        if (interrupted && !downstreamProgress) {
          setHistoryStatus("Some historical data could not be retrieved. Available results retained; resume with Sync history.");
          break;
        }
        if (!requests) {
          setHistoryStatus(result.history_progress?.failed_matches ? "Eligible batches processed. Failed matches remain; retry in a later sync." : "All currently eligible batches processed.");
          break;
        }
        setHistoryStatus("Processed " + batches + " batches. " + (interrupted ? "Some discovery or import requests were interrupted; continuing available work…" : "Continuing…"));
        if (!stopHistory.current) await new Promise(resolve => setTimeout(resolve, 750));
      }
      } while (!abort.signal.aborted && !stopHistory.current && batches < 100);
      if (historyOnly && !abort.signal.aborted) {
        if (stopHistory.current) setHistoryStatus("Paused. Imported records retained.");
        else if (batches >= 100) setHistoryStatus("Session batch limit reached. Resume with Sync history.");
      }
    } catch (failure) {
      if (!abort.signal.aborted) {
        setError(failure.message);
        closeDialog();
      }
    } finally {
      activeRequest.current = null;
      if (!abort.signal.aborted) setSyncing(false);
    }
  }

  return (
    <>
      <header className="apa-team-title"><h1>Teams</h1><p className="apa-muted">Manage your rosters and keep league data up to date.</p></header>
      <section className="apa-card apa-team-overview">
        <div className="apa-roster-heading">
          <h2>Your APA teams</h2>
          {snapshot?.sync_available && <button type="button" onClick={() => { setHistoryOnly(false); setRetryUnresolved(false); dialog.current?.showModal(); }} disabled={syncing}>Sync APA data</button>}
        </div>
        {snapshot?.synced_at && <p className="apa-muted">Last successful sync: {new Date(snapshot.synced_at).toLocaleString()} · APA data</p>}
        {!snapshot && !error && <p role="status">Loading synchronized teams…</p>}
        {error && <p className="apa-error" role="alert">{error}</p>}
        {snapshot && !snapshot.sync_available && <p className="apa-muted">Manual APA synchronization is unavailable for this account. Stored data remains readable.</p>}
        {snapshot && !selected && <p>No synchronized 8-ball teams yet.</p>}
        {selected && <>
          <TeamSelect id="synced-team" teams={teams} selectedId={selected.external_id} onChange={setSelectedId} />
          {!selected.in_latest_sync && <p className="apa-muted">Not returned by the latest sync. Last observed {new Date(selected.last_seen_at).toLocaleString()}.</p>}
          <div className="apa-team-summary">
            <div><small>Players</small><strong>{roster.length}</strong></div>
            <div><small>Average SL</small><strong>{levels.length ? (levels.reduce((a, b) => a + b, 0) / levels.length).toFixed(1) : "—"}</strong></div>
            <div><small>Skill range</small><strong>{levels.length ? Math.min(...levels) + "–" + Math.max(...levels) : "—"}</strong></div>
          </div>
          <div className="apa-team-roster">
            <h3>Roster</h3>
            <div className="apa-team-player-grid">
              {roster.map((player, index) => {
                const stats = counts.get(player.external_id);
                const played = stats?.matches_played;
                const won = stats?.matches_won;
                const known = Number.isInteger(played) && Number.isInteger(won) && played >= won && won >= 0;
                return <article className="apa-team-player-card" key={player.external_id || index}>
                  <span className="apa-team-skill" data-level={player.skill_level ?? "unknown"} aria-label={player.skill_level == null ? "Unknown skill level" : "Skill level " + player.skill_level}>{player.skill_level ?? "—"}</span>
                  <div><strong>{player.alias_external_id ? <Link to={"/players/" + encodeURIComponent(player.alias_external_id)}>{player.name}</Link> : player.name}</strong><small>{known ? won + " wins / " + played + " played" : "Statistics unavailable"}</small></div>
                  {known && played > 0 && <span className="apa-team-win-rate">{Math.round(100 * won / played)}%</span>}
                </article>;
              })}
            </div>
            {!roster.length && <p className="apa-muted">No roster players available.</p>}
          </div>
        </>}
      </section>
      {snapshot?.sync_available && <section className="apa-card">
        <div className="apa-roster-heading"><h2>Historical import</h2><button disabled={syncing} onClick={() => { setHistoryOnly(true); setRetryUnresolved(false); dialog.current?.showModal(); }}>Sync history</button><button className="apa-secondary" disabled={syncing} onClick={() => { setHistoryOnly(true); setRetryUnresolved(true); dialog.current?.showModal(); }}>Retry unresolved matches</button></div>
        <p className="apa-muted">Automatically imports successive bounded batches from verified player memberships. Keep this page open; previously imported results are retained.</p>
        {syncing && historyOnly && <button type="button" onClick={() => { stopHistory.current = true; setHistoryStatus("Pausing after the current batch…"); }}>Stop after current batch</button>}
        {historyStatus && <p role="status" className="apa-muted">{historyStatus}</p>}
        <div className="apa-team-summary">{[["Players", "players"], ["Sessions", "sessions"], ["Schedules", "schedules_imported"], ["Team matches", "team_matches"], ["Scored matches", "scored_matches"], ["Failed matches", "failed_matches"], ["Individual matches", "individual_matches"]].map(([label, key]) => <div key={key}><small>{label}</small><strong>{snapshot.history_progress?.[key] ?? 0}</strong></div>)}</div>
        {Object.keys(snapshot.history_progress?.failure_reasons || {}).length > 0 && <p className="apa-muted">Import failures: {Object.entries(snapshot.history_progress.failure_reasons).map(([reason, count]) => reason.replaceAll("_", " ") + ": " + count).join(" · ")}</p>}
        {snapshot.history_progress?.batch && <p role="status" className="apa-muted">Latest batch: {Object.entries(snapshot.history_progress.batch).map(([stage, result]) => stage + ": " + result.status.replaceAll("_", " ") + " (" + result.requests + " requests" + (result.failures == null ? "" : ", " + result.failures + " failed") + (result.eligible_matches == null ? "" : ", " + result.eligible_matches + " eligible") + ")").join(" · ")}</p>}
      </section>}
      {snapshot?.sync_available && <section className="apa-card">
        <details><summary>APA API diagnostics</summary>
          <p className="apa-muted">Read-only checks using your APA authorization. No league records are modified.</p>
          <form className="apa-roster-form" onSubmit={runDiagnostics} autoComplete="off">
            <label htmlFor="diagnostic-token">APA authorization token</label>
            <input id="diagnostic-token" name="diagnostic_token" type="password" required maxLength={8192} autoComplete="off" />
            <button disabled={diagnosing}>{diagnosing ? "Running diagnostics…" : "Run diagnostics"}</button>
          </form>
          {diagnostics && <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", fontSize: ".8rem" }}>{JSON.stringify(diagnostics, null, 2)}</pre>}
        </details>
      </section>}
      {snapshot?.sync_available && <dialog ref={dialog} className="apa-authorization-dialog" aria-labelledby="sync-heading" onCancel={event => {
        event.preventDefault();
        if (!syncing) closeDialog();
      }}>
        <section className="apa-card">
          <h2 id="sync-heading">{retryUnresolved ? "Retry unresolved matches" : historyOnly ? "Sync historical data" : "Sync APA data"}</h2>
          <p>Enter the authorization value from your own APA account. Submitting confirms authorized read-only access and retention of your team and roster data. The token is not saved.</p>
          <form className="apa-roster-form" onSubmit={sync} autoComplete="off">
            <fieldset disabled={syncing}>
              <label htmlFor="sync-token">APA authorization token</label>
              <input id="sync-token" ref={tokenField} type="password" autoComplete="off" spellCheck={false} maxLength={8192} required />
              {!historyOnly && <label className="apa-confirm"><input type="checkbox" checked={includeStats} onChange={event => setIncludeStats(event.target.checked)} /> Include player match statistics (experimental)</label>}
              {!historyOnly && includeStats && <p className="apa-muted">Imports team-roster statistics and experimental individual score history if supported. If APA rejects the expanded query, previously synchronized data is preserved.</p>}
              <div className="apa-roster-actions">
                <button type="submit">{syncing ? "Syncing…" : "Sync now"}</button>
                <button type="button" className="apa-secondary" onClick={closeDialog}>Cancel</button>
              </div>
            </fieldset>
          </form>
          {syncing && <p role="status">{historyOnly ? "Importing historical data. Keep this page open." : "Retrieving your teams and rosters. Keep this page open."}</p>}
        </section>
      </dialog>}
    </>
  );
}
