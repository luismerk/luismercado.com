import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import TemporaryConnection from "./TemporaryConnection";
import ConnectedTeams from "./ConnectedTeams";

export default function TeamScreen({ temporaryConnection, temporaryRoster, configuredConnection, temporaryCredential, temporarySession }) {
  const [teams, setTeams] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const abort = new AbortController();
    fetch("/api/teams", { credentials: "same-origin", cache: "no-store", signal: abort.signal, headers: { Accept: "application/json" } })
      .then(async (response) => {
        if (response.status === 401) throw new Error("Your session expired. Sign in again.");
        if (!response.ok) throw new Error("Unable to load your teams.");
        setTeams((await response.json()).teams);
      })
      .catch((failure) => { if (!abort.signal.aborted) setError(failure.message); });
    return () => abort.abort();
  }, []);

  const temporarySelected = temporaryConnection && temporarySession.mode !== "configured";

  return (
    <>
      <h1>Teams</h1>
      {!temporarySelected && (configuredConnection ? <ConnectedTeams /> : (
        <p className="apa-muted">Automatic roster synchronization is not connected yet. Previously saved teams are read-only.</p>
      ))}
      {temporaryConnection && <TemporaryConnection rosterEnabled={temporaryRoster} credential={temporaryCredential} session={temporarySession} configuredConnection={configuredConnection} />}
      {error && <p className="apa-error" role="alert">{error}</p>}
      {teams === null && !error && <p>Loading saved teams…</p>}
      {teams?.length === 0 && <section className="apa-card"><p>No synchronized or previously saved teams yet.</p></section>}
      {teams?.map((team) => (
        <section className="apa-card apa-roster-preview" key={team.id}>
          <h2>{team.name}</h2>
          <p className="apa-muted">Legacy saved team · Not synchronized</p>
          {team.players.length === 0 ? <p>No roster available. <Link to="/history">View session history</Link>.</p> : (
            <>
              <ul>
                {team.players.map((player) => <li key={player.id}><span>{player.name}</span><strong>{player.skill_level == null ? "Unknown SL" : `SL ${player.skill_level}`}</strong></li>)}
              </ul>
              <p><Link to="/stats">View player statistics</Link></p>
            </>
          )}
        </section>
      ))}
    </>
  );
}
