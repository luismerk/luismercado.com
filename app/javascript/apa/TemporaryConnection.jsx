import { useEffect, useRef, useState } from "react";
import TemporaryRosterPreview from "./TemporaryRosterPreview";

export default function TemporaryConnection({ rosterEnabled, credential }) {
  const tokenField = useRef(null);
  const activeRequest = useRef(null);
  const [hasToken, setHasToken] = useState(() => credential.has());
  const [confirmed, setConfirmed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [teams, setTeams] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    function onPageShow() {
      if (!credential.has()) {
        setHasToken(false);
        setTeams(null);
        setConfirmed(false);
      }
    }
    window.addEventListener("pageshow", onPageShow);
    return () => {
      window.removeEventListener("pageshow", onPageShow);
      activeRequest.current?.abort();
    };
  }, [credential]);

  function forget() {
    credential.clear();
    setHasToken(false);
    setTeams(null);
    setConfirmed(false);
    setError("");
  }

  function credentialLost(message) {
    forget();
    setError(message);
  }

  async function connect(event) {
    event.preventDefault();
    if (loading || !confirmed) return;
    if (!credential.has()) {
      const value = tokenField.current?.value;
      if (!value) {
        setHasToken(false);
        setError("Enter an APA authorization token first.");
        return;
      }
      credential.set(value);
      tokenField.current.value = "";
      setHasToken(true);
    }
    const abort = new AbortController();
    activeRequest.current = abort;
    setLoading(true);
    setConfirmed(false);
    setTeams(null);
    setError("");

    try {
      const result = await credential.request({
        csrf: document.querySelector('meta[name="csrf-token"]')?.content,
        signal: abort.signal
      });
      if (!abort.signal.aborted) setTeams(result.teams);
    } catch (failure) {
      if (!abort.signal.aborted) {
        setHasToken(credential.has());
        setError(failure.message || "The temporary connection was unsuccessful. Try again later.");
      }
    } finally {
      if (!abort.signal.aborted) setLoading(false);
    }
  }

  return (
    <section className="apa-card">
      <h2>Temporary APA connection</h2>
      <p className="apa-muted">Administrator only · Experimental · Read-only</p>
      <p>Use the short-lived Authorization header value from your own Member Services account exactly as provided, not your password. It stays in memory in this dashboard tab for manually requested lookups. Reloading or signing out clears it. Nothing is saved.</p>
      <form className="apa-roster-form" onSubmit={connect} autoComplete="off">
        <fieldset disabled={loading}>
          {hasToken ? <p role="status">Authorization token available in this tab.</p> : (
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
            <button type="submit" disabled={!confirmed}>{loading ? "Connecting…" : hasToken ? "Refresh temporary teams" : "Test connection"}</button>
            {hasToken && <button type="button" className="apa-secondary" onClick={forget}>Disconnect temporary token</button>}
          </div>
        </fieldset>
      </form>
      {error && <p className="apa-error" role="alert">{error}</p>}
      {teams !== null && (
        <div className="apa-roster-preview" role="status">
          <h2>Connection successful</h2>
          <p className="apa-muted">Live team list · Not saved · {teams.length} teams</p>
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
      {rosterEnabled && teams !== null && hasToken && <TemporaryRosterPreview teams={teams} credential={credential} onCredentialLost={credentialLost} />}
    </section>
  );
}
