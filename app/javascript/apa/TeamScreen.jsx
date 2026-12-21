import TemporaryConnection from "./TemporaryConnection";
import ConnectedTeams from "./ConnectedTeams";

export default function TeamScreen({ temporaryConnection, temporaryRoster, configuredConnection, temporaryCredential, temporarySession, modalOpen }) {
  const mode = temporaryConnection ? temporarySession.mode : "configured";
  const live = mode === "temporary" || (mode === "configured" && configuredConnection);

  return (
    <>
      <h1>Teams</h1>
      {live && <ConnectedTeams key={mode} credential={mode === "temporary" ? temporaryCredential : null} temporaryRoster={temporaryRoster} />}
      {temporaryConnection && !modalOpen && <TemporaryConnection credential={temporaryCredential} mode={mode} configuredConnection={configuredConnection} />}
      {!live && !temporaryConnection && <p className="apa-muted">APA connection is unavailable. Team and roster data cannot be loaded until APA is connected.</p>}
    </>
  );
}
