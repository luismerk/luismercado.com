import { useRef, useState } from "react";
import TemporaryRosterPreview from "./TemporaryRosterPreview";

export default function TemporaryConnection({ onSelectTeam, draftHasPlayers, rosterEnabled, onRosterPreview }) {
  const tokenField = useRef(null);
  const [confirmed, setConfirmed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [teams, setTeams] = useState(null);
  const [error, setError] = useState("");

  async function connect(event) {
    event.preventDefault();
    if (loading || !confirmed) return;

    // Never store the credential in React state, local storage, or a URL.
    const temporaryToken = tokenField.current.value;
    tokenField.current.value = "";
    setLoading(true);
    setConfirmed(false);
    setTeams(null);
    setError("");

    try {
      const csrf = document.querySelector('meta[name="csrf-token"]')?.content;
      const response = await fetch("/api/temporary-connection", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          "X-CSRF-Token": csrf || ""
        },
        body: JSON.stringify({ temporary_token: temporaryToken, confirmed: true })
      });
      if (response.status === 401) {
        setError("Your dashboard session expired. Sign in again.");
        return;
      }
      const result = await response.json();
      if (!response.ok) {
        setError(result.error || "The temporary connection was unsuccessful.");
        return;
      }
      setTeams(result.teams);
    } catch {
      setError("The temporary connection was unsuccessful. Try again later.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="apa-card">
      <h2>Temporary APA connection</h2>
      <p className="apa-muted">Administrator only · Experimental · Read-only</p>
      <p>Use the short-lived Authorization header value from your own Member Services account exactly as provided, not your password. This check retrieves only your team list; the application does not save the token or data.</p>
      <form className="apa-roster-form" onSubmit={connect} autoComplete="off">
        <fieldset disabled={loading}>
          <label htmlFor="apa-temporary-token">Temporary APA authorization token</label>
          <input ref={tokenField} id="apa-temporary-token" type="password" autoComplete="off"
            spellCheck={false} maxLength={8192} required />
          <label className="apa-confirm">
            <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} required />
            I am authorized to access this account and its team data for this personal experiment.
          </label>
          <div className="apa-roster-actions">
            <button type="submit" disabled={!confirmed}>{loading ? "Connecting…" : "Test connection"}</button>
          </div>
        </fieldset>
      </form>
      {error && <p className="apa-error" role="alert">{error}</p>}
      {teams !== null && (
        <div className="apa-roster-preview" role="status">
          <h2>Connection successful</h2>
          <p className="apa-muted">Live team list · Not saved · {teams.length} teams</p>
          {draftHasPlayers && <p>Clear the current roster draft before selecting a different team.</p>}
          {teams.length === 0 ? <p>No teams were returned.</p> : (
            <ul>
              {teams.map((team, index) => (
                <li key={`${team.external_id}-${index}`}>
                  <div><span>{team.name}</span> <strong>{team.format === "EIGHT" ? "8-ball" : team.format || "Unknown format"}</strong></div>
                  {team.format === "EIGHT" && (
                    <button type="button" className="apa-secondary" disabled={draftHasPlayers}
                      onClick={() => onSelectTeam(team.name)}>Use team</button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {rosterEnabled && teams !== null && <TemporaryRosterPreview teams={teams} onRosterPreview={onRosterPreview} draftHasPlayers={draftHasPlayers} />}
    </section>
  );
}
