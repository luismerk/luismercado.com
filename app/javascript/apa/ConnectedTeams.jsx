import { useEffect, useState } from "react";

async function requestData(path, body, signal) {
  const response = await fetch(path, {
    method: "POST",
    credentials: "same-origin",
    cache: "no-store",
    signal,
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      "X-CSRF-Token": document.querySelector('meta[name="csrf-token"]')?.content || ""
    },
    body: JSON.stringify(body)
  });
  if (response.status === 401) throw new Error("Your dashboard session expired. Sign in again.");
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Unable to retrieve APA data.");
  return result;
}

export default function ConnectedTeams() {
  const [teams, setTeams] = useState(null);
  const [rosterEnabled, setRosterEnabled] = useState(false);
  const [selectedId, setSelectedId] = useState("");
  const [roster, setRoster] = useState(null);
  const [error, setError] = useState("");
  const [rosterError, setRosterError] = useState("");
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    const abort = new AbortController();
    requestData("/api/connected-teams", {}, abort.signal)
      .then((result) => {
        if (abort.signal.aborted) return;
        setTeams(result.teams);
        setRosterEnabled(result.roster_enabled);
        setSelectedId(result.teams[0]?.external_id || "");
      })
      .catch((failure) => { if (!abort.signal.aborted) setError(failure.message); });
    return () => abort.abort();
  }, [refresh]);

  useEffect(() => {
    if (!rosterEnabled || !selectedId) return;
    const abort = new AbortController();
    requestData("/api/connected-teams/roster", { roster: { team_id: selectedId } }, abort.signal)
      .then((result) => { if (!abort.signal.aborted) setRoster(result.roster); })
      .catch((failure) => { if (!abort.signal.aborted) setRosterError(failure.message); });
    return () => abort.abort();
  }, [selectedId, rosterEnabled, refresh]);

  function reload() {
    setTeams(null);
    setSelectedId("");
    setRosterEnabled(false);
    setRoster(null);
    setError("");
    setRosterError("");
    setRefresh((value) => value + 1);
  }

  return (
    <section className="apa-card apa-roster-preview">
      <h2>Your APA teams</h2>
      {error && <p className="apa-error" role="alert">{error}</p>}
      {teams === null && !error && <p role="status">Loading teams from APA…</p>}
      {teams?.length === 0 && <p>No 8-ball teams returned by APA.</p>}
      {teams?.length > 0 && (
        <>
          <div className="apa-roster-form">
            <label htmlFor="connected-team">Team</label>
            <select id="connected-team" value={selectedId} onChange={(event) => {
              setRoster(null);
              setRosterError("");
              setSelectedId(event.target.value);
            }}>
              {teams.map((team) => <option key={team.external_id} value={team.external_id}>{team.name}</option>)}
            </select>
          </div>
          <p className="apa-muted">Live APA data · Not saved</p>
          {!rosterEnabled && <p>Live roster access is not configured yet.</p>}
          {rosterError && <p role="alert" className="apa-error">{rosterError}</p>}
          {rosterEnabled && !roster && !rosterError && <p role="status">Loading roster…</p>}
          {roster && (
            <ul>
              {roster.players.map((player, index) => (
                <li key={index}><span>{player.name}</span><strong>{player.skill_level == null ? "SL unknown" : `SL ${player.skill_level}`}</strong></li>
              ))}
            </ul>
          )}
        </>
      )}
      <div className="apa-roster-actions">
        <button type="button" className="apa-secondary" onClick={reload} disabled={teams === null && !error}>Refresh teams</button>
      </div>
    </section>
  );
}
