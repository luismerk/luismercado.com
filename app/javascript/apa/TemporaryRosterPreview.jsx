import { useEffect, useRef, useState } from "react";

export default function TemporaryRosterPreview({ teams, credential, onCredentialLost }) {
  const activeRequest = useRef(null);
  const [selectedId, setSelectedId] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [roster, setRoster] = useState(null);
  const [error, setError] = useState("");
  const eligible = teams.filter((team) => team.format === "EIGHT");

  useEffect(() => () => activeRequest.current?.abort(), []);

  if (eligible.length === 0) return <p>No 8-ball teams available for roster preview.</p>;

  async function preview(event) {
    event.preventDefault();
    if (!confirmed || !selectedId || loading) return;
    const abort = new AbortController();
    activeRequest.current = abort;
    setConfirmed(false);
    setLoading(true);
    setRoster(null);
    setError("");

    try {
      const result = await credential.request({
        teamId: selectedId,
        csrf: document.querySelector('meta[name="csrf-token"]')?.content,
        signal: abort.signal
      });
      if (!abort.signal.aborted) setRoster(result.roster);
    } catch (failure) {
      if (!abort.signal.aborted) {
        const message = failure.message || "Unable to preview this roster right now.";
        if (!credential.has()) onCredentialLost(message);
        else setError(message);
      }
    } finally {
      if (!abort.signal.aborted) setLoading(false);
    }
  }

  return (
    <div className="apa-roster-preview">
      <h2>Live roster preview</h2>
      <p>Experimental, read-only. Select your team to use the temporary authorization value already entered in this dashboard session. Only names and skill levels will be retrieved; nothing is saved.</p>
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
        </div>
      )}
    </div>
  );
}
