import { useEffect, useRef, useState } from "react";

export default function TemporaryConnection({ credential, mode, configuredConnection, headingId }) {
  const tokenField = useRef(null);
  const activeRequest = useRef(null);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const active = mode === "temporary";
  const missing = mode === "replacement_required" || !configuredConnection;
  const csrf = () => document.querySelector('meta[name="csrf-token"]')?.content;

  useEffect(() => () => activeRequest.current?.abort(), []);

  async function disconnect() {
    setLoading(true);
    setError("");
    try {
      await credential.disconnect({ csrf: csrf() });
      setShowForm(false);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setLoading(false);
    }
  }

  async function connect(event) {
    event.preventDefault();
    if (loading) return;
    const value = tokenField.current?.value;
    if (!value) return;
    const abort = new AbortController();
    activeRequest.current = abort;
    setLoading(true);
    setError("");
    try {
      await credential.test({ value, csrf: csrf(), signal: abort.signal });
      if (!abort.signal.aborted) setShowForm(false);
    } catch (failure) {
      if (!abort.signal.aborted) setError(failure.message || "Unable to connect to APA.");
    } finally {
      if (!abort.signal.aborted) setLoading(false);
    }
  }

  if (active) return (
    <div className="apa-roster-actions">
      <button type="button" className="apa-secondary" disabled={loading} onClick={disconnect}>
        {configuredConnection ? "Use configured connection" : "Disconnect APA"}
      </button>
      {error && <p className="apa-error" role="alert">{error}</p>}
    </div>
  );

  if (!missing && !showForm) return (
    <div className="apa-roster-actions"><button type="button" className="apa-secondary" onClick={() => setShowForm(true)}>Use temporary authorization</button></div>
  );

  return (
    <section className="apa-card">
      <h2 id={headingId}>{mode === "replacement_required" ? "Replace APA authorization" : "Connect to APA"}</h2>
      <p className="apa-muted">Enter the Authorization header from your own Member Services session. By selecting Test connection, you confirm that you are authorized to access this account. This read-only connection is retained for your current dashboard session.</p>
      <form className="apa-roster-form" onSubmit={connect} autoComplete="off">
        <fieldset disabled={loading}>
          <label htmlFor="apa-temporary-token">APA authorization token</label>
          <input ref={tokenField} id="apa-temporary-token" type="password" autoComplete="off" spellCheck={false} maxLength={8192} required />
          <div className="apa-roster-actions">
            <button type="submit" disabled={loading}>{loading ? "Connecting…" : "Test connection"}</button>
            {configuredConnection && <button type="button" className="apa-secondary" onClick={disconnect}>Use configured connection</button>}
          </div>
        </fieldset>
      </form>
      {error && <p className="apa-error" role="alert">{error}</p>}
    </section>
  );
}
