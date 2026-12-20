import { useState } from "react";
import { Link } from "react-router-dom";

export default function SaveOwnTeam({ roster }) {
  const [confirmed, setConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  async function save(event) {
    event.preventDefault();
    if (!confirmed || saving || saved) return;
    setSaving(true);
    setError("");
    try {
      const csrf = document.querySelector('meta[name="csrf-token"]')?.content;
      const response = await fetch("/api/teams", {
        method: "POST", credentials: "same-origin", cache: "no-store",
        headers: { "Content-Type": "application/json", Accept: "application/json", "X-CSRF-Token": csrf || "" },
        body: JSON.stringify({ confirmed: true, roster: { team_name: roster.team_name, players: roster.players } })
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
      <label className="apa-confirm"><input type="checkbox" checked={confirmed} required disabled={saving} onChange={(event) => setConfirmed(event.target.checked)} /> This is my own team's roster and I have permission to retain it.</label>
      <div className="apa-roster-actions"><button type="submit" disabled={!confirmed || saving}>{saving ? "Saving…" : "Save own team"}</button></div>
      {error && <p className="apa-error" role="alert">{error}</p>}
    </form>
  );
}
