import type { ScoreObservation } from "../types/apa.ts";
import type { PlayerProfile } from "../types/apaAnalytics.ts";
import { isInteger } from "../types/apa.ts";
import type { ProfileDrillHandler, ProfileDrill } from "./playerProfileDrilldown.ts";
import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { filterProfileScores, profileSessionKey, profileSessionLabel } from "./playerProfileFilters";
import { drilldownRows } from "./playerProfileDrilldown";
import PlayerPerformanceCharts from "./PlayerPerformanceCharts";

function summary(rows: readonly ScoreObservation[]) {
  const wins = rows.filter((row) => row.won === true).length;
  const scored = rows.filter((row): row is ScoreObservation & { points: number } => isInteger(row.points));
  const points = scored.reduce((total, row) => total + row.points, 0);
  return {
    points,
    ppm: scored.length ? (points / scored.length).toFixed(2) : "—",
    played: rows.length,
    wins,
    losses: rows.length - wins,
    rate: rows.length ? Math.round((1000 * wins) / rows.length) / 10 + "%" : "—",
  };
}

function Breakdown({
  title,
  groups,
  rows,
  field,
  onDrill,
}: {
  title: string;
  groups: number[];
  rows: ScoreObservation[];
  field: "skill_level";
  onDrill: ProfileDrillHandler;
}) {
  return (
    <section className="apa-card">
      <h2>{title}</h2>
      <div className="apa-player-table-wrap">
        <table className="apa-scout-table">
          <thead>
            <tr>
              {["Group", "Played", "Won", "Lost", "Win %", "Points", "PPM"].map((label) => (
                <th key={label} scope="col">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {groups.map((group) => {
              const stats = summary(rows.filter((row) => row[field] === group));
              return (
                <tr key={group}>
                  <th scope="row">{group}</th>
                  <td>
                    <button
                      type="button"
                      className="apa-secondary"
                      disabled={!stats.played}
                      onClick={() => onDrill("skill", "Own SL " + group, group)}
                    >
                      {stats.played}
                    </button>
                  </td>
                  <td>{stats.wins}</td>
                  <td>{stats.losses}</td>
                  <td>{stats.rate}</td>
                  <td>{stats.points}</td>
                  <td>{stats.ppm}</td>
                </tr>
              );
            })}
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
export default function PlayerProfileScreen() {
  const { aliasId } = useParams();
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [error, setError] = useState("");
  const [session, setSession] = useState("");
  const [team, setTeam] = useState("");
  const [skill, setSkill] = useState("");
  const [opponentSkill, setOpponentSkill] = useState("");
  const [drill, setDrill] = useState<ProfileDrill | null>(null);
  const historyRef = useRef<HTMLElement | null>(null);
  const openDrill: ProfileDrillHandler = (...args) => {
    const [kind, label, value] = args;
    if (kind === "skill" || kind === "opponentSkill") {
      setDrill({ kind, label, value });
    } else if (kind === "opponent") {
      setDrill({ kind, label, value });
    } else {
      setDrill({ kind, label });
    }
    historyRef.current?.focus({ preventScroll: true });
    historyRef.current?.scrollIntoView({ block: "start" });
  };
  function clearFilters() {
    setDrill(null);
    setSession("");
    setTeam("");
    setSkill("");
    setOpponentSkill("");
  }
  useEffect(() => {
    const controller = new AbortController();
    setProfile(null);
    setError("");
    clearFilters();
    fetch("/api/players/" + encodeURIComponent(aliasId ?? ""), {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    })
      .then(async (response) => {
        const data: PlayerProfile = await response.json();
        if (!response.ok) {
          throw new Error(data.error || "Unable to load player.");
        }
        return data;
      })
      .then((data) => {
        if (!controller.signal.aborted) {
          setProfile(data);
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setError(err.message);
        }
      });
    return () => controller.abort();
  }, [aliasId]);
  if (error) {
    return (
      <>
        <Link to="/players">Back to players</Link>
        <h1>Player profile</h1>
        <p role="alert">{error}</p>
      </>
    );
  }
  if (!profile) {
    return <p role="status">Loading player profile…</p>;
  }
  const sessions = [
    ...new Map(
      [...profile.memberships, ...profile.scores].map((row) => [profileSessionKey(row), profileSessionLabel(row)]),
    ).entries(),
  ];
  const rows = filterProfileScores(profile.scores, { session, team, skill, opponentSkill });
  const teamOptions = [
    ...new Map(
      [...profile.memberships, ...profile.scores]
        .filter((row) => row.team_external_id != null)
        .map((row) => [String(row.team_external_id), row]),
    ).entries(),
  ].sort((a, b) => (a[1].team_name ?? "").localeCompare(b[1].team_name ?? ""));
  const historyRows = drilldownRows(rows, drill);
  const stats = summary(rows);
  const latest = profile.scores.find((row) => Number.isInteger(row.skill_level));
  const teams = [...new Set(profile.memberships.map((row) => row.team_name))];
  const opponents = new Map<string, { name: string | null | undefined; rows: ScoreObservation[] }>();
  rows.forEach((row) => {
    const key = row.opponent_alias_external_id;
    if (!key) {
      return;
    }
    const entry = opponents.get(key) ?? { name: row.opponent_name, rows: [] };
    entry.rows.push(row);
    opponents.set(key, entry);
  });
  const headToHead = [...opponents.entries()].sort(
    (a, b) => b[1].rows.length - a[1].rows.length || (a[1].name ?? "").localeCompare(b[1].name ?? ""),
  );
  const recent = rows.slice(0, 10);
  const streak = rows.length ? rows.findIndex((row) => row.won !== rows[0].won) : 0;
  const streakLength = streak === -1 ? rows.length : streak;
  return (
    <div className="apa-player-profile">
      <Link className="apa-profile-back" to="/players">
        ‹ Back to players
      </Link>
      <header className="apa-team-title">
        <h1>{profile.name}</h1>
        <div className="apa-profile-overview">
          <span className="apa-profile-level">{latest ? "SL " + latest.skill_level : "SL —"}</span>
          <div>
            <strong>{teams.join(" · ") || "No imported memberships"}</strong>
            <p className="apa-muted">Last recorded skill level · APA alias {profile.alias_external_id}</p>
          </div>
        </div>
        <p className="apa-muted">Imported results only. Missing history is not a loss.</p>
      </header>
      <section className="apa-card">
        <h2>Performance overview</h2>
        <p className="apa-muted">
          {profile.scores.length} imported individual results across {sessions.length} known sessions. Coverage is
          limited to imported history.
        </p>
        <PlayerProfileFilters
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
        <PlayerProfileMetrics stats={stats} openDrill={openDrill} />
      </section>
      <section className="apa-card apa-profile-form">
        <h2>Recent form</h2>
        <p className="apa-muted">Latest imported matches, newest first, within the selected filters.</p>
        <div className="apa-evidence-legend">
          {recent.map((row) => (
            <span
              key={row.external_id}
              data-tone={row.won ? "positive" : "negative"}
              title={row.opponent_name + " · " + (row.starts_at || "Unknown date")}
            >
              {row.won ? "W" : "L"} · {row.points} pts
            </span>
          ))}
        </div>
        <p>
          {rows.length
            ? streakLength + " consecutive " + (rows[0].won ? "win(s)" : "loss(es)") + " in imported results"
            : "No imported matches."}
        </p>
      </section>
      <PlayerPerformanceCharts rows={rows} allRows={rows} onDrill={openDrill} />

      <section className="apa-card apa-profile-memberships">
        <h2>Team memberships</h2>
        {profile.memberships.map((row) => (
          <p key={row.team_external_id}>
            {profileSessionLabel(row)} ·{" "}
            <Link to={"/history/teams/" + encodeURIComponent(row.team_external_id)}>{row.team_name}</Link>
          </p>
        ))}
      </section>
      <Breakdown
        title="Own skill level"
        groups={[2, 3, 4, 5, 6, 7]}
        rows={rows}
        field="skill_level"
        onDrill={openDrill}
      />

      <HeadToHeadRecords headToHead={headToHead} openDrill={openDrill} />
      <IndividualMatchHistory historyRef={historyRef} drill={drill} historyRows={historyRows} setDrill={setDrill} />
    </div>
  );
}

function PlayerProfileFilters({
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

function PlayerProfileMetrics({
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

function HeadToHeadRecords({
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

function IndividualMatchHistory({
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
