import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import TeamSelect from "./TeamSelect";
import { useSnapshotTeam } from "./useSnapshotTeam";
import { lineupCombinations, knownSkill } from "./lineupCombinations";

async function readJson(path, signal) {
  const response = await fetch(path, { credentials: "same-origin", cache: "no-store", signal, headers: { Accept: "application/json" } });
  if (response.status === 401) throw new Error("Your session expired. Sign in again.");
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Unable to load lineups.");
  return result;
}

function TeamLineups({ team }) {
  const [unavailable, setUnavailable] = useState([]);
  const [required, setRequired] = useState([]);
  const players = team.players.map((player, id) => ({ ...player, id }));

  function toggleAvailability(id) {
    setUnavailable((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
    setRequired((current) => current.filter((item) => item !== id));
  }

  function toggleRequired(id) {
    setRequired((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  }

  if (!players.length) return <section className="apa-card"><p>This team has no synchronized roster. <Link to="/team">View teams</Link>.</p></section>;
  if (players.length > 8) return <section className="apa-card"><p>This roster exceeds the supported eight-player roster size.</p></section>;

  const playerById = new Map(players.map((player) => [player.id, player]));
  const candidates = lineupCombinations(players).filter((lineup) =>
    lineup.player_ids.every((id) => !unavailable.includes(id)) && required.every((id) => lineup.player_ids.includes(id))
  );
  const available = players.filter((player) => knownSkill(player) && !unavailable.includes(player.id)).length;

  return (
    <>
      <section className="apa-card">
        <h2>Match-night availability</h2>
        <p className="apa-muted">Players are assumed available until unchecked. Require a player to include them in every result. Unknown skill levels cannot be used.</p>
        <div className="apa-roster-form">
          {players.map((player) => (
            <fieldset key={player.id} className="apa-lineup-player">
              <legend>{player.name} · SL {player.skill_level ?? "unknown"}</legend>
              <label className="apa-confirm">
                <input type="checkbox" checked={!unavailable.includes(player.id)}
                  onChange={() => toggleAvailability(player.id)} /> Available
              </label>
              <label className="apa-confirm">
                <input type="checkbox" checked={required.includes(player.id)}
                  disabled={!knownSkill(player) || unavailable.includes(player.id)}
                  onChange={() => toggleRequired(player.id)} /> Must play
              </label>
            </fieldset>
          ))}
          <div className="apa-roster-actions"><button type="button" className="apa-secondary" onClick={() => { setUnavailable([]); setRequired([]); }}>Reset availability</button></div>
        </div>
      </section>
      <section className="apa-card" aria-live="polite">
        <h2>{candidates.length} valid skill combinations</h2>
        <p className="apa-muted">{available} available with known skill levels · {required.length} required · sorted by highest combined skill, not predicted performance.</p>
        {candidates.length === 0 && <p>No full five-player lineup fits these selections. Check availability, required players, and saved skill levels. Short-handed matches and local eligibility rules require separate checks.</p>}
        {candidates.map((lineup) => (
          <section className="apa-card apa-roster-preview" key={lineup.player_ids.join("-")}>
            <h2>{lineup.total_skill}/23 · {lineup.seniors} senior {lineup.seniors === 1 ? "player" : "players"}</h2>
            <p className="apa-muted">{lineup.remaining_skill} skill points remaining</p>
            <ul>
              {lineup.player_ids.map((id) => {
                const player = playerById.get(id);
                return <li key={id}><span>{player.name}</span><strong>SL {player.skill_level}</strong></li>;
              })}
            </ul>
          </section>
        ))}
      </section>
    </>
  );
}

export default function LineupsScreen() {
  const [snapshot, setSnapshot] = useState(null);
  const teams = snapshot?.teams || [];
  const [selected, setSelectedId] = useSnapshotTeam(teams);
  const [error, setError] = useState("");

  useEffect(() => {
    const abort = new AbortController();
    readJson("/api/league-snapshot", abort.signal)
      .then(result => { if (!abort.signal.aborted) setSnapshot(result); })
      .catch((failure) => { if (!abort.signal.aborted) setError(failure.message); });
    return () => abort.abort();
  }, []);

  return (
    <>
      <h1>Lineup planner</h1>
      <p className="apa-muted">Full open 8-ball matches only: five distinct players, a maximum combined skill level of 23 and at most two SL 6–7 players. Uses synchronized APA roster levels, not live APA data. Confirm current skill levels and official match eligibility before playing. Selections are temporary.</p>
      {error && <p className="apa-error" role="alert">{error}</p>}
      {snapshot === null && !error && <p>Loading your teams…</p>}
      {snapshot && teams.length === 0 && <section className="apa-card"><p>No synchronized teams yet.</p><Link to="/team">View teams</Link></section>}
      {selected && <>
        <section className="apa-card">
          <TeamSelect id="lineup-team" teams={teams} selectedId={selected.external_id} onChange={setSelectedId} />
          <p className="apa-muted">{selected.in_latest_sync ? "Roster synchronized" : "Previously synchronized team · Last observed"} {new Date(selected.last_seen_at).toLocaleString()}</p>
        </section>
        <TeamLineups key={selected.external_id} team={selected} />
      </>}
    </>
  );
}
