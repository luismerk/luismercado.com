import { useRef, useState } from "react";
import TemporaryConnection from "./TemporaryConnection";
import SaveOwnTeam from "./SaveOwnTeam";

const skillLevels = [2, 3, 4, 5, 6, 7];
const maxPlayers = 8;
const emptyPlayer = (id) => ({ id, name: "", skill_level: "" });

export default function TeamScreen({ temporaryConnection, temporaryRoster }) {
  const nextId = useRef(2);
  const [teamName, setTeamName] = useState("");
  const [players, setPlayers] = useState([emptyPlayer(1)]);
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [pastedRows, setPastedRows] = useState("");
  const [importConfirmed, setImportConfirmed] = useState(false);
  const [importError, setImportError] = useState("");
  const [importing, setImporting] = useState(false);
  const draftHasPlayers = players.some((player) => player.name.trim() || player.skill_level !== "");

  function clearPreview() {
    setPreview(null);
    setError("");
  }

  function chooseTeam(name) {
    setTeamName(name);
    clearPreview();
    setImportError("");
  }

  function useLiveRoster(roster) {
    if (draftHasPlayers || importing || loading) return;
    setTeamName(roster.team_name);
    setPlayers(roster.players.map((player) => ({
      id: nextId.current++,
      name: player.name,
      skill_level: player.skill_level == null ? "" : String(player.skill_level)
    })));
    setPreview(roster);
    setPastedRows("");
    setImportConfirmed(false);
    setImportError("");
    setError("");
  }

  function resetDraft() {
    setPlayers([emptyPlayer(nextId.current++)]);
    setPastedRows("");
    setImportConfirmed(false);
    setImportError("");
    clearPreview();
  }

  async function importRows(event) {
    event.preventDefault();
    if (importing || !importConfirmed || draftHasPlayers) return;
    setImporting(true);
    setImportError("");
    clearPreview();

    try {
      const csrf = document.querySelector('meta[name="csrf-token"]')?.content;
      const response = await fetch("/api/roster/import-preview", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          "X-CSRF-Token": csrf || ""
        },
        body: JSON.stringify({ confirmed: true, roster: { team_name: teamName, pasted_rows: pastedRows } })
      });
      if (response.status === 401) {
        setImportError("Your session expired. Sign in again.");
        return;
      }
      const result = await response.json();
      if (!response.ok) {
        setImportError(result.error || "Unable to import the roster.");
        return;
      }
      setTeamName(result.roster.team_name);
      setPlayers(result.roster.players.map((player) => ({
        id: nextId.current++,
        name: player.name,
        skill_level: player.skill_level == null ? "" : String(player.skill_level)
      })));
      setPreview(result.roster);
      setPastedRows("");
      setImportConfirmed(false);
    } catch {
      setImportError("Unable to import the roster right now.");
    } finally {
      setImporting(false);
    }
  }

  function updatePlayer(id, field, value) {
    setPlayers((current) => current.map((player) => player.id === id ? { ...player, [field]: value } : player));
    clearPreview();
  }

  function addPlayer() {
    if (players.length >= maxPlayers) return;
    const player = emptyPlayer(nextId.current++);
    setPlayers((current) => [...current, player]);
    clearPreview();
  }

  function removePlayer(id) {
    setPlayers((current) => current.filter((player) => player.id !== id));
    clearPreview();
  }

  async function submit(event) {
    event.preventDefault();
    if (loading) return;
    setLoading(true);
    clearPreview();

    try {
      const csrf = document.querySelector('meta[name="csrf-token"]')?.content;
      const response = await fetch("/api/roster/preview", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          "X-CSRF-Token": csrf || ""
        },
        body: JSON.stringify({
          roster: {
            team_name: teamName,
            players: players.map(({ name, skill_level }) => ({
              name,
              skill_level: skill_level === "" ? null : Number(skill_level)
            }))
          }
        })
      });

      if (response.status === 401) {
        setError("Your session expired. Sign in again to preview your roster.");
        return;
      }

      const result = await response.json();
      if (!response.ok) {
        setError(result.error || "Unable to preview the roster.");
        return;
      }
      setPreview(result.roster);
    } catch {
      setError("Unable to preview the roster right now. Try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <h1>Team</h1>
      {temporaryConnection && <TemporaryConnection rosterEnabled={temporaryRoster} onRosterPreview={useLiveRoster} onSelectTeam={chooseTeam} draftHasPlayers={draftHasPlayers || importing || loading} />}
      <section className="apa-card">
        <h2>Import roster rows</h2>
        <p>Paste your authorized roster from a spreadsheet: player name, then an optional skill level in the next column. No APA player data is fetched or saved.</p>
        <form className="apa-roster-form" onSubmit={importRows}>
          <fieldset disabled={importing || loading || draftHasPlayers}>
            <label htmlFor="paste-team">Team name</label>
            <input id="paste-team" value={teamName} maxLength={80} required onChange={(event) => { setTeamName(event.target.value); clearPreview(); }} />
            <label htmlFor="paste-rows">Player rows (one per line)</label>
            <textarea id="paste-rows" rows={5} maxLength={4096} value={pastedRows} required onChange={(event) => setPastedRows(event.target.value)} />
            <label className="apa-confirm"><input type="checkbox" required checked={importConfirmed} onChange={(event) => setImportConfirmed(event.target.checked)} /> I have permission to use this roster data.</label>
            <div className="apa-roster-actions"><button type="submit" disabled={!importConfirmed}>{importing ? "Importing…" : "Import and preview"}</button></div>
          </fieldset>
        </form>
        {draftHasPlayers && <p className="apa-muted">Clear the current draft to import a new roster.</p>}
        {importError && <p className="apa-error" role="alert">{importError}</p>}
      </section>
      <section className="apa-card">
        <h2>Roster data</h2>
        <p className="apa-muted">Manual entry · Independent of APA connection</p>
        <p>Enter a draft 8-ball roster. This preview is not saved; leaving this screen clears it.</p>
        <form className="apa-roster-form" onSubmit={submit}>
          <fieldset disabled={loading || importing}>
            <label htmlFor="roster-team">Team name</label>
            <input id="roster-team" value={teamName} maxLength={80} required onChange={(event) => {
              setTeamName(event.target.value);
              clearPreview();
            }} />
            <div className="apa-roster-heading">
              <h2>Players</h2>
              <span className="apa-muted">{players.length} / {maxPlayers}</span>
            </div>
            {players.map((player, index) => (
              <div className="apa-roster-row" key={player.id}>
                <div>
                  <label htmlFor={`player-name-${player.id}`}>Player {index + 1} name</label>
                  <input id={`player-name-${player.id}`} value={player.name} maxLength={80} required
                    onChange={(event) => updatePlayer(player.id, "name", event.target.value)} />
                </div>
                <div>
                  <label htmlFor={`player-skill-${player.id}`}>Skill level</label>
                  <select id={`player-skill-${player.id}`} value={player.skill_level}
                    onChange={(event) => updatePlayer(player.id, "skill_level", event.target.value)}>
                    <option value="">Unknown</option>
                    {skillLevels.map((level) => <option value={level} key={level}>{level}</option>)}
                  </select>
                </div>
                <button type="button" className="apa-secondary" disabled={players.length === 1}
                  aria-label={`Remove player ${index + 1}`} onClick={() => removePlayer(player.id)}>Remove</button>
              </div>
            ))}
            <div className="apa-roster-actions">
              <button type="button" className="apa-secondary" onClick={resetDraft}>Clear draft</button>
              <button type="button" className="apa-secondary" disabled={players.length >= maxPlayers} onClick={addPlayer}>Add player</button>
              <button type="submit">{loading ? "Validating…" : "Preview roster"}</button>
            </div>
          </fieldset>
        </form>
        {error && <p className="apa-error" role="alert">{error}</p>}
      </section>
      {preview && (
        <section className="apa-card apa-roster-preview" aria-live="polite">
          <h2>{preview.team_name}</h2>
          <p className="apa-muted">{preview.source === "apa_temporary" ? "Temporary APA preview" : "Manual preview"} · Not saved · {preview.players.length} players</p>
          {preview.players.length < 5 && <p className="apa-muted">Draft roster is not yet complete for regular 8-ball team play.</p>}
          <ul>
            {preview.players.map((player, index) => (
              <li key={index}><span>{player.name}</span><strong>{player.skill_level == null ? "Unknown SL" : `SL ${player.skill_level}`}</strong></li>
            ))}
          </ul>
          {preview.source === "manual" && <SaveOwnTeam roster={preview} />}
        </section>
      )}
    </>
  );
}
