import { EvidenceImportSummary, historyStatus } from "./EvidenceImportSummary";
import type { SnapshotTeam, EvidenceMap, RosterPlayer, OpponentRoster, ScoreObservation } from "../types/apa.ts";
import { useState } from "react";
import { crossSessionEvidence } from "./historyEvidence";
import { Link } from "react-router-dom";

type HistoryEvidenceProps = {
  team: SnapshotTeam;
  opponent?: OpponentRoster | null;
  teams: readonly SnapshotTeam[];
  normalizedHistory?: EvidenceMap;
};

export function HistoryEvidence({ team, opponent, teams, normalizedHistory }: HistoryEvidenceProps) {
  const [audit, setAudit] = useState<{ player: RosterPlayer; sl?: number; scores: ScoreObservation[] } | null>(null);
  const [scope, setScope] = useState("current");
  const [session, setSession] = useState("");
  const players = [...(team.players || []), ...(opponent?.players || [])];
  const { entries, matchEntries } = crossSessionEvidence(teams, players, normalizedHistory);
  const sessions = [
    ...new Set(
      entries.flatMap(({ history }) => (history?.scores || []).map((score) => score.session_name).filter(Boolean)),
    ),
  ].sort();
  const imported = matchEntries.filter((entry) => Array.isArray(entry.scores));
  const individualCount = imported.reduce((sum, entry) => sum + (entry.scores?.length ?? 0) / 2, 0);
  const failures = matchEntries.filter((entry) => entry.status !== "complete");
  const rejected = entries.filter(({ history }) => history?.status === "access_rejected").length;
  const expired = entries.some(({ history }) => history?.status === "token_expired");
  return (
    <section className="apa-history-evidence">
      <h3>Historical matchup evidence</h3>
      <p className="apa-muted">
        Career-wide imported results for the selected roster and upcoming opponent, including other teams and seasons.
        By default only matches played at each player’s current skill level count. The import totals below cover all
        loaded evidence, not just this roster.
      </p>
      <EvidenceImportSummary
        imported={imported}
        individualCount={individualCount}
        failures={failures}
        matchEntries={matchEntries}
        team={team}
        rejected={rejected}
        entries={entries}
        expired={expired}
      />
      <EvidenceFilters
        scope={scope}
        setScope={setScope}
        setAudit={setAudit}
        session={session}
        setSession={setSession}
        sessions={sessions}
      />
      {!entries.length ? (
        <p>No roster players available.</p>
      ) : (
        <EvidenceGroups
          team={team}
          entries={entries}
          opponent={opponent}
          scope={scope}
          session={session}
          setAudit={setAudit}
          matchEntries={matchEntries}
        />
      )}
      <div className="apa-evidence-legend">
        <span data-tone="positive">Above 50%</span>
        <span data-tone="even">50%</span>
        <span data-tone="negative">Below 50%</span>
        <span data-tone="unknown">No data</span>
      </div>
      <p className="apa-muted">
        Records show wins / matches at{" "}
        {scope === "current" ? "the player's current skill level" : "all historical personal skill levels"}.{" "}
        {scope === "team" && " Only matches with the roster team name are included."} Missing data is not a loss.
      </p>
      {audit && <PlayerEvidenceAudit audit={audit} setAudit={setAudit} />}
    </section>
  );
}

function EvidenceFilters({
  scope,
  setScope,
  setAudit,
  session,
  setSession,
  sessions,
}: {
  scope: string;
  setScope: import("react").Dispatch<import("react").SetStateAction<string>>;
  setAudit: import("react").Dispatch<
    import("react").SetStateAction<{ player: RosterPlayer; sl?: number; scores: ScoreObservation[] } | null>
  >;
  session: string;
  setSession: import("react").Dispatch<import("react").SetStateAction<string>>;
  sessions: (import("../types/apa.ts").Nullable<string> | undefined)[];
}) {
  return (
    <div className="apa-evidence-filters">
      <label>
        Historical scope{" "}
        <select
          value={scope}
          onChange={(event) => {
            setScope(event.target.value);
            setAudit(null);
          }}
        >
          <option value="current">All teams · Current skill level</option>
          <option value="all">All teams · All skill levels</option>
          <option value="team">Roster team history · All skill levels</option>
        </select>
      </label>
      <label>
        Session{" "}
        <select
          value={session}
          onChange={(event) => {
            setSession(event.target.value);
            setAudit(null);
          }}
        >
          <option value="">All imported sessions</option>
          {sessions.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </label>
    </div>
  );
}

type EvidenceGroupsProps = {
  team: SnapshotTeam;
  entries: {
    player: RosterPlayer & { external_id: import("../types/apa.ts").ExternalId };
    history: { scores: ScoreObservation[]; status: string } | undefined;
  }[];
  opponent: OpponentRoster | null | undefined;
  scope: string;
  session: string;
  setAudit: import("react").Dispatch<
    import("react").SetStateAction<{ player: RosterPlayer; sl?: number; scores: ScoreObservation[] } | null>
  >;
  matchEntries: import("../types/apa.ts").MatchEvidence<ScoreObservation>[];
};

function EvidenceGroups({ team, entries, opponent, scope, session, setAudit, matchEntries }: EvidenceGroupsProps) {
  return (
    <div className="apa-evidence-groups">
      {[
        {
          name: team.name,
          rows: entries.slice(0, (team.players || []).filter((player) => player.external_id).length),
        },
        {
          name: opponent?.name || "Opponent",
          rows: entries.slice((team.players || []).filter((player) => player.external_id).length),
        },
      ]
        .filter((group) => group.rows.length)
        .map((group, groupIndex) => (
          <section key={groupIndex} className="apa-evidence-group">
            <h4>
              {group.name} <small>{group.rows.length} players</small>
            </h4>
            <div className="apa-evidence-player-grid">
              {group.rows.map(({ player, history }, index) => {
                const current = (history?.scores || []).filter(
                  (score) =>
                    (scope !== "current" || score.skill_level === player.skill_level) &&
                    (!session || score.session_name === session) &&
                    (scope !== "team" || score.team_name === group.name),
                );
                const wins = current.filter((score) => score.won === true).length;
                return (
                  <article className="apa-evidence-player" key={player.external_id + ":" + index}>
                    <header>
                      <div>
                        <strong>
                          {player.alias_external_id ? (
                            <Link to={"/players/" + encodeURIComponent(player.alias_external_id)}>{player.name}</Link>
                          ) : (
                            player.name
                          )}
                        </strong>
                        <small>
                          SL {player.skill_level ?? "—"} ·{" "}
                          {current.length ? wins + "/" + current.length + " wins" : "No matching results"}
                        </small>
                      </div>
                      {current.length > 0 && (
                        <strong className="apa-evidence-rate" data-tone={evidenceTone(wins, current.length)}>
                          {Math.round((100 * wins) / current.length)}%
                        </strong>
                      )}
                    </header>
                    <EvidenceSkillGrid current={current} setAudit={setAudit} player={player} />
                    <button
                      type="button"
                      className="apa-secondary"
                      onClick={() => setAudit({ player, scores: current })}
                    >
                      View {current.length} contributing matches
                    </button>
                    {history?.status !== "complete" && (
                      <small className="apa-muted">
                        {historyStatus[history?.status ?? ""] ||
                          (matchEntries.length ? "No imported results" : "Not synced")}
                      </small>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        ))}
    </div>
  );
}

function PlayerEvidenceAudit({
  audit,
  setAudit,
}: {
  audit: { player: RosterPlayer; sl?: number; scores: ScoreObservation[] };
  setAudit: import("react").Dispatch<
    import("react").SetStateAction<{ player: RosterPlayer; sl?: number; scores: ScoreObservation[] } | null>
  >;
}) {
  return (
    <section className="apa-card">
      <div className="apa-roster-heading">
        <h4>
          {audit.player.name} · {audit.sl ? "vs SL " + audit.sl : "All contributing matches"}
        </h4>
        <button type="button" onClick={() => setAudit(null)}>
          Close details
        </button>
      </div>
      <p>
        {audit.scores.filter((score) => score.won === true).length} wins / {audit.scores.length} matches
        {" · APA alias "}
        {audit.player.alias_external_id || "Unavailable"}
      </p>
      {!audit.scores.length && <p>No imported matches contribute to this statistic.</p>}
      <div style={{ overflowX: "auto" }}>
        <table className="apa-scout-table">
          <thead>
            <tr>
              {[
                "Date / session",
                "Team / opponent team",
                "Opponent",
                "SL / opponent SL",
                "Racks",
                "Points",
                "Result",
                "Source",
              ].map((label) => (
                <th key={label} scope="col">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[...audit.scores]
              .sort((a, b) => String(b.starts_at || "").localeCompare(String(a.starts_at || "")))
              .map((score) => (
                <tr key={score.external_id}>
                  <td>
                    {score.starts_at ? new Date(score.starts_at).toLocaleDateString() : "Unknown date"}
                    <br />
                    {[score.session_name, score.session_year].filter(Boolean).join(" ") || "Unknown session"}
                  </td>
                  <td>
                    {score.team_name || "Unknown team"}
                    <br />
                    vs {score.opponent_team_name || "Unknown team"}
                  </td>
                  <td>{score.opponent_name || "APA player " + score.opponent_external_id}</td>
                  <td>
                    {score.skill_level} / {score.opponent_skill_level}
                  </td>
                  <td>
                    {score.racks_won ?? "—"} / {score.opponent_racks_won ?? "—"}
                  </td>
                  <td>
                    {score.points ?? "—"} / {score.opponent_points ?? "—"}
                  </td>
                  <td>{score.won ? "Win" : "Loss"}</td>
                  <td>
                    <a
                      href={
                        "https://league.poolplayers.com/Philadelphia/match/" +
                        encodeURIComponent(score.match_external_id ?? "")
                      }
                      target="_blank"
                      rel="noreferrer"
                    >
                      APA #{score.match_external_id}
                    </a>
                    <br />
                    Position {score.match_position ?? "—"}
                    <br />
                    {score.external_id.startsWith("history:") ? "Historical import" : "Original sync"}
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function evidenceTone(wins: number, played: number) {
  if (!played) {
    return "unknown";
  }
  if (wins * 2 === played) {
    return "even";
  }
  return wins * 2 > played ? "positive" : "negative";
}

function EvidenceSkillGrid({
  current,
  setAudit,
  player,
}: {
  current: ScoreObservation[];
  setAudit: import("react").Dispatch<
    import("react").SetStateAction<{ player: RosterPlayer; sl?: number; scores: ScoreObservation[] } | null>
  >;
  player: RosterPlayer & { external_id: import("../types/apa.ts").ExternalId };
}) {
  return (
    <div className="apa-evidence-skill-grid">
      {[2, 3, 4, 5, 6, 7].map((sl) => {
        const scores = current.filter((score) => score.opponent_skill_level === sl);
        const won = scores.filter((score) => score.won === true).length;
        return (
          <button
            type="button"
            onClick={() => setAudit({ player, sl, scores })}
            key={sl}
            className="apa-evidence-skill"
            data-empty={!scores.length}
            data-tone={evidenceTone(won, scores.length)}
            title={scores.length ? won + " wins, " + (scores.length - won) + " losses" : "No imported matches"}
          >
            <small>SL {sl}</small>
            <strong>{scores.length ? won + "/" + scores.length : "—"}</strong>
            {scores.length > 0 && (
              <span className="apa-evidence-track" aria-hidden="true">
                <span style={{ width: (100 * won) / scores.length + "%" }} />
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
