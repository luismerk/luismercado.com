import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

export default function SaveOwnTeam({ roster }) {
  const [confirmed, setConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [teams, setTeams] = useState(null);
  const [targetId, setTargetId] = useState("");
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    const abort = new AbortController();
    fetch("/api/teams", { credentials: "same-origin", cache: "no-store", signal: abort.signal, headers: { Accept: "application/json" } })
      .then(async (response) => {
        if (!response.ok) throw new Error("Unable to load saved teams.");
        setTeams((await response.json()).teams);
      })
      .catch((failure) => { if (!abort.signal.aborted) setLoadError(failure.message); });
    return () => abort.abort();
  }, []);

  const existing = teams?.find((team) => team.name === roster.team_name);
  const canSave = teams !== null && (existing ? existing.players.length === 0 && targetId === String(existing.id) : targetId === "");

  async function save(event) {
    event.preventDefault();
    if (!confirmed || saving || saved || !canSave) return;
    setSaving(true);
    setError("");
    try {
      const csrf = document.querySelector('meta[name="csrf-token"]')?.content;
      const response = await fetch("/api/teams", {
        method: "POST", credentials: "same-origin", cache: "no-store",
        headers: { "Content-Type": "application/json", Accept: "application/json", "X-CSRF-Token": csrf || "" },
        body: JSON.stringify({ confirmed: true, roster: { team_name: roster.team_name, players: roster.players }, ...(targetId ? { team_id: Number(targetId) } : {}) })
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error || "Unable to save the team.");
        return;
      }
      setSaved(true);
    } catch {
      setError("Unable to save the team right now.");
    } finally {
      setSaving(false);
    }
  }

  if (saved) return <p role="status">Your team is saved. <Link to="/stats" className="apa-link">Record statistics</Link></p>;

  return (
    <form className="apa-roster-form" onSubmit={save}>
      <p>Save a roster you are authorized to retain so you can track your own team over time.</p>
      {loadError && <p role="alert" className="apa-error">{loadError}</p>}
      {teams === null && !loadError && <p>Checking saved teams…</p>}
      {existing && existing.players.length === 0 && (
        <>
          <label htmlFor="attach-roster-team">Save roster to existing team</label>
          <select id="attach-roster-team" value={targetId} disabled={saving} onChange={(event) => setTargetId(event.target.value)}>
            <option value="">Choose a team</option>
            <option value={existing.id}>{existing.name} (preserve history)</option>
          </select>
        </>
      )}
      {existing && existing.players.length > 0 && <p role="alert">This team already has a roster. Existing players and history will not be replaced.</p>}
      <label className="apa-confirm"><input type="checkbox" checked={confirmed} required disabled={saving} onChange={(event) => setConfirmed(event.target.checked)} /> This is my own team's roster and I have permission to retain it.</label>
      <div className="apa-roster-actions"><button type="submit" disabled={!confirmed || saving || !canSave}>{saving ? "Saving…" : "Save own team"}</button></div>
      {error && <p className="apa-error" role="alert">{error}</p>}
    </form>
  );
}
