import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

async function readJson(path, signal) {
  const response = await fetch(path, { credentials: "same-origin", cache: "no-store", signal, headers: { Accept: "application/json" } });
  if (response.status === 401) throw new Error("Your session expired. Sign in again.");
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Unable to load lineups.");
  return result;
}

function TeamLineups({ teamId }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [unavailable, setUnavailable] = useState([]);
  const [required, setRequired] = useState([]);

  useEffect(() => {
    const abort = new AbortController();
    readJson(`/api/teams/${teamId}/lineups`, abort.signal)
      .then(setData)
      .catch((failure) => { if (!abort.signal.aborted) setError(failure.message); });
    return () => abort.abort();
  }, [teamId]);

  function toggleAvailability(id) {
    setUnavailable((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
    setRequired((current) => current.filter((item) => item !== id));
  }

  function toggleRequired(id) {
    setRequired((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  }

  if (error) return <section className="apa-card"><p className="apa-error" role="alert">{error}</p></section>;
  if (!data) return <p>Loading lineup combinations…</p>;
  if (!data.team.players.length) return <section className="apa-card"><p>This team has no saved roster. Live APA rosters are not yet connected to the lineup planner. <Link to="/team">View teams</Link>.</p></section>;

  const players = data.team.players;
  const playerById = new Map(players.map((player) => [player.id, player]));
  const candidates = data.combinations.filter((lineup) =>
    lineup.player_ids.every((id) => !unavailable.includes(id)) && required.every((id) => lineup.player_ids.includes(id))
  );
  const available = players.filter((player) => player.skill_level !== null && !unavailable.includes(player.id)).length;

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
                  disabled={player.skill_level === null || unavailable.includes(player.id)}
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
  const [teams, setTeams] = useState(null);
  const [teamId, setTeamId] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const abort = new AbortController();
    readJson("/api/teams", abort.signal)
      .then((result) => {
        setTeams(result.teams);
        setTeamId(String(result.teams.find((team) => team.players.length)?.id || result.teams[0]?.id || ""));
      })
      .catch((failure) => { if (!abort.signal.aborted) setError(failure.message); });
    return () => abort.abort();
  }, []);

  return (
    <>
      <h1>Lineup planner</h1>
      <p className="apa-muted">Full open 8-ball matches only: five distinct players, a maximum combined skill level of 23 and at most two SL 6–7 players. Uses previously saved roster levels, not live APA data. Confirm current skill levels and official match eligibility before playing. Selections are temporary.</p>
      {error && <p className="apa-error" role="alert">{error}</p>}
      {teams === null && !error && <p>Loading your teams…</p>}
      {teams?.length === 0 && <section className="apa-card"><p>No synchronized or previously saved teams yet.</p><Link to="/team">View teams</Link></section>}
      {teams?.length > 0 && (
        <>
          <section className="apa-card apa-roster-form">
            <label htmlFor="lineup-team">Your team</label>
            <select id="lineup-team" value={teamId} onChange={(event) => setTeamId(event.target.value)}>
              {teams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}
            </select>
          </section>
          <TeamLineups key={teamId} teamId={teamId} />
        </>
      )}
    </>
  );
}
