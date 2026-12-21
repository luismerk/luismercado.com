import { useEffect, useRef, useState } from "react";
import TeamSelect from "./TeamSelect";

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
  const [snapshot, setSnapshot] = useState(null);
  const [selectedId, setSelectedId] = useState("");
  const [syncing, setSyncing] = useState(false);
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
  const selected = teams.find(team => team.external_id === selectedId)
    || teams.find(team => team.in_latest_sync) || teams[0];

  function closeDialog() {
    if (tokenField.current) tokenField.current.value = "";
    dialog.current?.close();
  }

  async function sync(event) {
    event.preventDefault();
    if (syncing) return;
    const value = tokenField.current?.value;
    if (!value) return;
    tokenField.current.value = "";
    const abort = new AbortController();
    activeRequest.current = abort;
    setSyncing(true);
    setError("");
    try {
      const result = await snapshotRequest({
        method: "POST", signal: abort.signal,
        headers: { "Content-Type": "application/json", "X-CSRF-Token": document.querySelector('meta[name="csrf-token"]')?.content || "" },
        body: JSON.stringify({ confirmed: true, temporary_token: value, include_player_stats: includeStats })
      });
      if (!abort.signal.aborted) {
        setSnapshot(result);
        closeDialog();
      }
    } catch (failure) {
      if (!abort.signal.aborted) {
        setError(failure.message);
        closeDialog();
      }
    } finally {
      if (!abort.signal.aborted) setSyncing(false);
    }
  }

  return (
    <>
      <h1>Teams</h1>
      <section className="apa-card">
        <div className="apa-roster-heading">
          <h2>Your APA teams</h2>
          {snapshot?.sync_available && <button type="button" onClick={() => dialog.current?.showModal()} disabled={syncing}>Sync APA data</button>}
        </div>
        {snapshot?.synced_at && <p className="apa-muted">Last successful sync: {new Date(snapshot.synced_at).toLocaleString()} · APA data</p>}
        {!snapshot && !error && <p role="status">Loading synchronized teams…</p>}
        {error && <p className="apa-error" role="alert">{error}</p>}
        {snapshot && !snapshot.sync_available && <p className="apa-muted">Manual APA synchronization is unavailable for this account. Stored data remains readable.</p>}
        {snapshot && !selected && <p>No synchronized 8-ball teams yet.</p>}
        {selected && <>
          <TeamSelect id="synced-team" teams={teams} selectedId={selected.external_id} onChange={setSelectedId} />
          {!selected.in_latest_sync && <p className="apa-muted">Not returned by the latest sync. Last observed {new Date(selected.last_seen_at).toLocaleString()}.</p>}
          <div className="apa-roster-preview apa-team-roster">
          <h3>Roster</h3>
          <ul>
            {selected.players.map((player, index) => <li key={index}><span>{player.name}</span><strong>{player.skill_level == null ? "Unknown SL" : `SL ${player.skill_level}`}</strong></li>)}
          </ul>
          </div>
        </>}
      </section>
      {snapshot?.sync_available && <dialog ref={dialog} className="apa-authorization-dialog" aria-labelledby="sync-heading" onCancel={event => {
        event.preventDefault();
        if (!syncing) closeDialog();
      }}>
        <section className="apa-card">
          <h2 id="sync-heading">Sync APA data</h2>
          <p>Enter the authorization value from your own APA account. Submitting confirms authorized read-only access and retention of your team and roster data. The token is not saved.</p>
          <form className="apa-roster-form" onSubmit={sync} autoComplete="off">
            <fieldset disabled={syncing}>
              <label htmlFor="sync-token">APA authorization token</label>
              <input id="sync-token" ref={tokenField} type="password" autoComplete="off" spellCheck={false} maxLength={8192} required />
              <label className="apa-confirm"><input type="checkbox" checked={includeStats} onChange={event => setIncludeStats(event.target.checked)} /> Include player match statistics (experimental)</label>
              {includeStats && <p className="apa-muted">Imports team-roster matches played and won if supported. If APA rejects the expanded query, previously synchronized data is preserved.</p>}
              <div className="apa-roster-actions">
                <button type="submit">{syncing ? "Syncing…" : "Sync now"}</button>
                <button type="button" className="apa-secondary" onClick={closeDialog}>Cancel</button>
              </div>
            </fieldset>
          </form>
          {syncing && <p role="status">Retrieving your teams and rosters. Keep this page open.</p>}
        </section>
      </dialog>}
    </>
  );
}
