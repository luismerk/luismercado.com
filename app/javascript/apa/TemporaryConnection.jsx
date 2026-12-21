import { useEffect, useRef, useState } from "react";
import TemporaryRosterPreview from "./TemporaryRosterPreview";

export default function TemporaryConnection({ rosterEnabled, credential, session, configuredConnection }) {
  const tokenField = useRef(null);
  const activeRequest = useRef(null);
  const hasToken = session.mode === "temporary";
  const selected = session.mode !== "configured";
  const teams = session.teams;
  const [confirmed, setConfirmed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    function onPageShow() {
      if (!credential.has()) {
        setConfirmed(false);
      }
    }
    window.addEventListener("pageshow", onPageShow);

    // A full reload or a return to Team should show the live teams using
    // the already-confirmed session credential, not require another test.
    const abort = new AbortController();
    const restored = credential.restoreTeams({
      csrf: document.querySelector('meta[name="csrf-token"]')?.content,
      signal: abort.signal
    });
    if (restored) {
      activeRequest.current = abort;
      setLoading(true);
      setError("");
      restored.catch(failure => {
        if (!abort.signal.aborted) setError(failure.message || "Unable to load your APA teams.");
      }).finally(() => {
        if (!abort.signal.aborted) setLoading(false);
      });
    }

    return () => {
      window.removeEventListener("pageshow", onPageShow);
      activeRequest.current?.abort();
    };
  }, [credential]);

  async function forget() {
    setLoading(true);
    setError("");
    try {
      await credential.disconnect({ csrf: document.querySelector('meta[name="csrf-token"]')?.content });
      setConfirmed(false);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setLoading(false);
    }
  }

  function credentialLost(message) {
    setConfirmed(false);
    setError(message);
  }

  async function connect(event) {
    event.preventDefault();
    if (loading || !confirmed) return;
    if (!credential.has()) {
      const value = tokenField.current?.value;
      if (!value) {
        setError("Enter an APA authorization token first.");
        return;
      }
      tokenField.current.value = "";
      credential.set(value);
    }
    const abort = new AbortController();
    activeRequest.current = abort;
    setLoading(true);
    setConfirmed(false);
    setError("");

    try {
      const result = await credential.request({
        csrf: document.querySelector('meta[name="csrf-token"]')?.content,
        signal: abort.signal
      });
      if (!abort.signal.aborted && result.remembered === false) setError("The token is too large for protected session storage. It works in this tab but must be entered again after reloading.");
    } catch (failure) {
      if (!abort.signal.aborted) {
        setError(failure.message || "The temporary connection was unsuccessful. Try again later.");
      }
    } finally {
      if (!abort.signal.aborted) setLoading(false);
    }
  }

  return (
    <section className="apa-card">
      <h2>{selected ? "Your APA teams · Temporary connection" : "Temporary APA connection"}</h2>
      <p className="apa-muted">Administrator only · Experimental · Read-only</p>
      <p>Use the short-lived Authorization header value from your own Member Services account exactly as provided, not your password. Once tested successfully, the authorization is retained for your signed-in dashboard session, including page reloads. The Team page loads live teams using that authorization; no additional token entry or test is needed. Signing out, disconnecting or credential rejection clears it. League data is not saved.</p>
      <form className="apa-roster-form" onSubmit={connect} autoComplete="off">
        <fieldset disabled={loading}>
          {hasToken ? <p role="status">Authorization selected for live team and roster requests.</p> : (
            <>
              <label htmlFor="apa-temporary-token">Temporary APA authorization token</label>
              <input ref={tokenField} id="apa-temporary-token" type="password" autoComplete="off"
                spellCheck={false} maxLength={8192} required />
            </>
          )}
          <label className="apa-confirm">
            <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} required />
            I am authorized to access this account and its team data for this personal experiment.
          </label>
          <div className="apa-roster-actions">
            <button type="submit" disabled={!confirmed}>{loading ? "Connecting…" : hasToken ? "Refresh teams" : "Test connection"}</button>
            {selected && <button type="button" className="apa-secondary" onClick={forget}>{configuredConnection ? "Use configured connection" : "Disconnect temporary connection"}</button>}
          </div>
        </fieldset>
      </form>
      {error && <p className="apa-error" role="alert">{error}</p>}
      {teams !== null && (
        <div className="apa-roster-preview" role="status">
          <h2>Connection successful</h2>
          <p className="apa-muted">Last retrieved team list · Not saved · {teams.length} teams</p>
          {teams.length === 0 ? <p>No teams were returned.</p> : (
            <ul>
              {teams.map((team, index) => (
                <li key={`${team.external_id}-${index}`}>
                  <div><span>{team.name}</span> <strong>{team.format === "EIGHT" ? "8-ball" : team.format || "Unknown format"}</strong></div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {rosterEnabled && teams !== null && hasToken && !loading && <TemporaryRosterPreview teams={teams} credential={credential} onCredentialLost={credentialLost} />}
    </section>
  );
}
