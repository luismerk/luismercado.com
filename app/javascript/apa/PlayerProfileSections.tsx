import type { ScoreObservation } from "../types/apa.ts";
import type { ProfileDrillHandler, ProfileDrill } from "./playerProfileDrilldown.ts";
import { Link } from "react-router-dom";
import { profileSessionLabel } from "./playerProfileFilters";
import { summary } from "./PlayerProfileScreen";

export function PlayerProfileFilters({
  session,
  setSession,
  setDrill,
  sessions,
  team,
  setTeam,
  teamOptions,
  skill,
  setSkill,
  opponentSkill,
  setOpponentSkill,
  clearFilters,
}: {
  session: string;
  setSession: import("react").Dispatch<import("react").SetStateAction<string>>;
  setDrill: import("react").Dispatch<import("react").SetStateAction<ProfileDrill | null>>;
  sessions: [string, import("../types/apa.ts").Nullable<string> | undefined][];
  team: string;
  setTeam: import("react").Dispatch<import("react").SetStateAction<string>>;
  teamOptions: [string, import("../types/apaAnalytics.ts").PlayerMembership | ScoreObservation][];
  skill: string;
  setSkill: import("react").Dispatch<import("react").SetStateAction<string>>;
  opponentSkill: string;
  setOpponentSkill: import("react").Dispatch<import("react").SetStateAction<string>>;
  clearFilters: () => void;
}) {
  return (
    <PlayerProfileFilterControls
      session={session}
      setSession={setSession}
      setDrill={setDrill}
      sessions={sessions}
      team={team}
      setTeam={setTeam}
      teamOptions={teamOptions}
      skill={skill}
      setSkill={setSkill}
      opponentSkill={opponentSkill}
      setOpponentSkill={setOpponentSkill}
      clearFilters={clearFilters}
    />
  );
}

export function PlayerProfileMetrics({
  stats,
  openDrill,
}: {
  stats: { points: number; ppm: string; played: number; wins: number; losses: number; rate: string };
  openDrill: ProfileDrillHandler;
}) {
  return (
    <div className="apa-evidence-metrics">
      {(
        [
          [stats.played, "Played"],
          [stats.wins, "Wins"],
          [stats.losses, "Losses"],
          [stats.rate, "Win rate"],
          [stats.points, "Points earned"],
          [stats.ppm, "Points per match"],
        ] as const
      ).map(([value, label]) => (
        <div key={label}>
          <button
            type="button"
            className="apa-secondary"
            onClick={() => openDrill(metricDrill(label), label)}
            aria-label={"View matches contributing to " + label}
          >
            <strong>{value}</strong>
            <span>{label}</span>
          </button>
        </div>
      ))}
    </div>
  );
}

export function HeadToHeadRecords({
  headToHead,
  openDrill,
}: {
  headToHead: [string, { name: string | null | undefined; rows: ScoreObservation[] }][];
  openDrill: ProfileDrillHandler;
}) {
  return (
    <section className="apa-card">
      <h2>Head-to-head records</h2>
      <p className="apa-muted">Opponents grouped by stable APA alias across teams and sessions.</p>
      {!headToHead.length && <p>No imported opponents.</p>}
      <div className="apa-player-table-wrap">
        <table className="apa-scout-table">
          <thead>
            <tr>
              {["Opponent", "Played", "Won", "Lost", "Win %", "Points", "PPM"].map((label) => (
                <th key={label} scope="col">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {headToHead.map(([alias, opponent]) => {
              const record = summary(opponent.rows);
              return (
                <tr key={alias}>
                  <th scope="row">
                    <Link to={"/players/" + encodeURIComponent(alias)}>{opponent.name}</Link>
                  </th>
                  <td>
                    <button
                      type="button"
                      className="apa-secondary"
                      onClick={() => openDrill("opponent", "vs " + opponent.name, alias)}
                    >
                      {record.played}
                    </button>
                  </td>
                  <td>{record.wins}</td>
                  <td>{record.losses}</td>
                  <td>{record.rate}</td>
                  <td>{record.points}</td>
                  <td>{record.ppm}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function IndividualMatchHistory({
  historyRef,
  drill,
  historyRows,
  setDrill,
}: {
  historyRef: import("react").RefObject<HTMLElement | null>;
  drill: ProfileDrill | null;
  historyRows: ScoreObservation[];
  setDrill: import("react").Dispatch<import("react").SetStateAction<ProfileDrill | null>>;
}) {
  return (
    <section className="apa-card" ref={historyRef} tabIndex={-1}>
      <h2>Individual match history</h2>
      {drill && (
        <div>
          <p role="status">
            {drill.label} · {historyRows.length} contributing matches
          </p>
          <button type="button" className="apa-secondary" onClick={() => setDrill(null)}>
            Show all filtered matches
          </button>
        </div>
      )}
      {!historyRows.length && <p>No imported results for this selection.</p>}
      <div className="apa-player-table-wrap">
        <table className="apa-scout-table">
          <thead>
            <tr>
              {["Date / session", "Team / opponent team", "Opponent", "SL", "Racks", "Points", "Result", "Match"].map(
                (label) => (
                  <th key={label} scope="col">
                    {label}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {historyRows.map((row) => (
              <tr key={row.external_id}>
                <td>
                  {row.starts_at ? new Date(row.starts_at).toLocaleDateString() : "Unknown"}
                  <br />
                  {profileSessionLabel(row)}
                </td>
                <td>
                  {row.team_name}
                  <br />
                  vs {row.opponent_team_name}
                </td>
                <td>
                  {row.opponent_alias_external_id ? (
                    <Link to={"/players/" + encodeURIComponent(row.opponent_alias_external_id)}>
                      {row.opponent_name}
                    </Link>
                  ) : (
                    row.opponent_name
                  )}
                </td>
                <td>
                  {row.skill_level} / {row.opponent_skill_level}
                </td>
                <td>
                  {row.racks_won} / {row.opponent_racks_won}
                </td>
                <td>
                  {row.points} / {row.opponent_points}
                </td>
                <td>
                  <span className="apa-profile-result" data-tone={row.won ? "positive" : "negative"}>
                    {row.won ? "Win" : "Loss"}
                  </span>
                </td>
                <td>
                  {row.team_external_id && row.match_external_id ? (
                    <Link
                      to={
                        "/matches/" +
                        encodeURIComponent(row.team_external_id) +
                        "/" +
                        encodeURIComponent(row.match_external_id)
                      }
                    >
                      Match details
                    </Link>
                  ) : (
                    "—"
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function metricDrill(label: string): "wins" | "losses" | "points" | "all" {
  if (label === "Wins") {
    return "wins";
  }
  if (label === "Losses") {
    return "losses";
  }
  return label.startsWith("Points") ? "points" : "all";
}

type PlayerProfileFilterControlsProps = {
  session: string;
  setSession: import("react").Dispatch<import("react").SetStateAction<string>>;
  setDrill: import("react").Dispatch<import("react").SetStateAction<ProfileDrill | null>>;
  sessions: [string, import("../types/apa.ts").Nullable<string> | undefined][];
  team: string;
  setTeam: import("react").Dispatch<import("react").SetStateAction<string>>;
  teamOptions: [string, import("../types/apaAnalytics.ts").PlayerMembership | ScoreObservation][];
  skill: string;
  setSkill: import("react").Dispatch<import("react").SetStateAction<string>>;
  opponentSkill: string;
  setOpponentSkill: import("react").Dispatch<import("react").SetStateAction<string>>;
  clearFilters: () => void;
};

function PlayerProfileFilterControls({
  session,
  setSession,
  setDrill,
  sessions,
  team,
  setTeam,
  teamOptions,
  skill,
  setSkill,
  opponentSkill,
  setOpponentSkill,
  clearFilters,
}: PlayerProfileFilterControlsProps) {
  return (
    <div className="apa-evidence-filters">
      <label>
        Session
        <select
          value={session}
          onChange={(event) => {
            setSession(event.target.value);
            setDrill(null);
          }}
        >
          <option value="">All imported sessions</option>
          {sessions.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Team
        <select
          value={team}
          onChange={(event) => {
            setTeam(event.target.value);
            setDrill(null);
          }}
        >
          <option value="">All teams</option>
          {teamOptions.map(([id, row]) => (
            <option key={id} value={id}>
              {row.team_name} · {profileSessionLabel(row)} · #{id}
            </option>
          ))}
        </select>
      </label>
      <label>
        Own skill level
        <select
          value={skill}
          onChange={(event) => {
            setSkill(event.target.value);
            setDrill(null);
          }}
        >
          <option value="">All levels</option>
          {[2, 3, 4, 5, 6, 7].map((sl) => (
            <option key={sl} value={sl}>
              {sl}
            </option>
          ))}
        </select>
      </label>
      <label>
        Opponent skill level
        <select
          value={opponentSkill}
          onChange={(event) => {
            setOpponentSkill(event.target.value);
            setDrill(null);
          }}
        >
          <option value="">All levels</option>
          {[2, 3, 4, 5, 6, 7].map((sl) => (
            <option key={sl} value={sl}>
              {sl}
            </option>
          ))}
        </select>
      </label>
      {(session || team || skill || opponentSkill) && (
        <button type="button" className="apa-secondary" onClick={clearFilters}>
          Clear filters
        </button>
      )}
    </div>
  );
}
