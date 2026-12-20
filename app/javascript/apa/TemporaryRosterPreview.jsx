import { useRef, useState } from "react";

export default function TemporaryRosterPreview({ teams, onRosterPreview, draftHasPlayers }) {
  const tokenField = useRef(null);
  const [selectedId, setSelectedId] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [roster, setRoster] = useState(null);
  const [error, setError] = useState("");
  const eligible = teams.filter((team) => team.format === "EIGHT");

  if (eligible.length === 0) return <p>No 8-ball teams available for roster preview.</p>;

  async function preview(event) {
    event.preventDefault();
    if (!confirmed || !selectedId || loading) return;
    const temporaryToken = tokenField.current.value;
    tokenField.current.value = "";
    setConfirmed(false);
    setLoading(true);
    setRoster(null);
    setError("");

    try {
      const csrf = document.querySelector('meta[name="csrf-token"]')?.content;
      const response = await fetch("/api/temporary-connection/roster", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          "X-CSRF-Token": csrf || ""
        },
        body: JSON.stringify({ confirmed: true, temporary_token: temporaryToken, roster: { team_id: selectedId } })
      });
      if (response.status === 401) {
        setError("Your dashboard session expired. Sign in again.");
        return;
      }
      const result = await response.json();
      if (!response.ok) {
        setError(result.error || "Unable to preview this roster.");
        return;
      }
      setRoster(result.roster);
    } catch {
      setError("Unable to preview this roster right now.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="apa-roster-preview">
      <h2>Live roster preview</h2>
      <p>Experimental, read-only. Select your team and enter a fresh APA authorization value. Only names and skill levels will be retrieved; nothing is saved.</p>
      <form className="apa-roster-form" onSubmit={preview} autoComplete="off">
        <fieldset disabled={loading}>
          <label htmlFor="apa-roster-team">8-ball team</label>
          <select id="apa-roster-team" required value={selectedId} onChange={(event) => {
            setSelectedId(event.target.value);
            setRoster(null);
            setError("");
            setConfirmed(false);
          }}>
            <option value="">Select your team</option>
            {eligible.map((team, index) => <option key={`${team.external_id}-${index}`} value={team.external_id}>{team.name}</option>)}
          </select>
          <label htmlFor="apa-roster-token">Fresh APA authorization token</label>
          <input id="apa-roster-token" ref={tokenField} type="password" autoComplete="off" maxLength={8192} required spellCheck={false} />
          <label className="apa-confirm"><input type="checkbox" checked={confirmed} required onChange={(event) => setConfirmed(event.target.checked)} /> I am authorized to retrieve this team's roster for personal use.</label>
          <div className="apa-roster-actions"><button type="submit" disabled={!confirmed || !selectedId}>{loading ? "Checking team and roster…" : "Preview live roster"}</button></div>
        </fieldset>
      </form>
      {error && <p className="apa-error" role="alert">{error}</p>}
      {roster && (
        <div aria-live="polite">
          <h2>{roster.team_name}</h2>
          <p className="apa-muted">Live roster · Not saved · {roster.players.length} players</p>
          <ul>
            {roster.players.map((player, index) => (
              <li key={index}><span>{player.name}</span><strong>{player.skill_level == null ? "Unknown SL" : `SL ${player.skill_level}`}</strong></li>
            ))}
          </ul>
          <button type="button" className="apa-secondary" disabled={draftHasPlayers} onClick={() => onRosterPreview(roster)}>Use in roster draft</button>
          {draftHasPlayers && <p className="apa-muted">Clear the existing draft before copying this roster.</p>}
        </div>
      )}
    </div>
  );
}
