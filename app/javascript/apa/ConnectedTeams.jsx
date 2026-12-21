import { useEffect, useState } from "react";
import { lastLiveTeam, rememberLiveTeam, selectLiveTeam, liveTeamLabel } from "./liveTeamSelection";

const csrfToken = () => document.querySelector('meta[name="csrf-token"]')?.content;

async function requestData(path, body, signal) {
  const response = await fetch(path, {
    method: "POST",
    credentials: "same-origin",
    cache: "no-store",
    signal,
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      "X-CSRF-Token": csrfToken() || ""
    },
    body: JSON.stringify(body)
  });
  if (response.status === 401) throw new Error("Your dashboard session expired. Sign in again.");
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Unable to retrieve APA data.");
  return result;
}

export default function ConnectedTeams({ credential = null, temporaryRoster = false }) {
  // After a successful initial test, reuse that team response rather than
  // requesting it twice. A reload has no in-memory result and fetches it once.
  const [teams, setTeams] = useState(null);
  const [rosterEnabled, setRosterEnabled] = useState(false);
  const [selectedId, setSelectedId] = useState("");
  const [roster, setRoster] = useState(null);
  const [error, setError] = useState("");
  const [rosterError, setRosterError] = useState("");
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    const abort = new AbortController();
    const cached = credential?.getSnapshot().teams;
    const request = credential
      ? (refresh === 0 && cached !== null && cached !== undefined
        ? Promise.resolve({ teams: cached })
        : credential.request({ csrf: csrfToken(), signal: abort.signal }))
      : requestData("/api/connected-teams", {}, abort.signal);
    request.then((result) => {
      if (abort.signal.aborted) return;
      const eligible = result.teams.filter(team => team.format === "EIGHT");
      const selected = selectLiveTeam(eligible, lastLiveTeam());
      setTeams(eligible);
      setRosterEnabled(credential ? temporaryRoster : result.roster_enabled);
      setSelectedId(selected);
      if (selected) rememberLiveTeam(selected);
    }).catch(failure => { if (!abort.signal.aborted) setError(failure.message); });
    return () => abort.abort();
  }, [credential, temporaryRoster, refresh]);

  useEffect(() => {
    if (!rosterEnabled || !selectedId) return;
    const abort = new AbortController();
    const request = credential
      ? credential.request({ teamId: selectedId, csrf: csrfToken(), signal: abort.signal })
      : requestData("/api/connected-teams/roster", { roster: { team_id: selectedId } }, abort.signal);
    request.then(result => { if (!abort.signal.aborted) setRoster(result.roster); })
      .catch(failure => { if (!abort.signal.aborted) setRosterError(failure.message); });
    return () => abort.abort();
  }, [credential, selectedId, rosterEnabled, refresh]);

  function reload() {
    setTeams(null);
    setSelectedId("");
    setRosterEnabled(false);
    setRoster(null);
    setError("");
    setRosterError("");
    setRefresh(value => value + 1);
  }

  return (
    <section className="apa-card apa-roster-preview">
      <h2>Your APA teams</h2>
      {credential && !credential.isRemembered() && teams !== null && <p className="apa-error" role="status">The token is too large for protected session storage. It works in this tab but must be entered again after reloading.</p>}
      {error && <p className="apa-error" role="alert">{error}</p>}
      {teams === null && !error && <p role="status">Loading teams from APA…</p>}
      {teams?.length === 0 && <p>No 8-ball teams returned by APA.</p>}
      {teams?.length > 0 && (
        <>
          <div className="apa-roster-form">
            <label htmlFor="connected-team">Team</label>
            <select id="connected-team" value={selectedId} onChange={event => {
              setRoster(null);
              setRosterError("");
              rememberLiveTeam(event.target.value);
              setSelectedId(event.target.value);
            }}>
              {teams.map(team => <option key={team.external_id} value={team.external_id}>{liveTeamLabel(team)}</option>)}
            </select>
          </div>
          <p className="apa-muted">Live APA data · Not saved</p>
          {!rosterEnabled && <p>Live roster access is not configured yet.</p>}
          {rosterError && <p role="alert" className="apa-error">{rosterError}</p>}
          {rosterEnabled && !roster && !rosterError && <p role="status">Loading roster…</p>}
          {roster && (
            <>
              <h3>{roster.team_name}</h3>
              {roster.players.length === 0 ? <p>No players returned by APA.</p> : <ul>
                {roster.players.map((player, index) => (
                  <li key={index}><span>{player.name}</span><strong>{player.skill_level == null ? "SL unknown" : `SL ${player.skill_level}${player.skill_level < 2 || player.skill_level > 7 ? " (outside 8-ball range)" : ""}`}</strong></li>
                ))}
              </ul>}
            </>
          )}
        </>
      )}
      <div className="apa-roster-actions">
        <button type="button" className="apa-secondary" onClick={reload} disabled={teams === null && !error}>Refresh teams</button>
      </div>
    </section>
  );
}
