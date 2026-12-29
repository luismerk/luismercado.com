import type { ScoreObservation } from "../types/apa.ts";
import type { PlayerProfile } from "../types/apaAnalytics.ts";
import { isInteger } from "../types/apa.ts";
import type { ProfileDrillHandler, ProfileDrill } from "./playerProfileDrilldown.ts";
import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { filterProfileScores, profileSessionKey, profileSessionLabel } from "./playerProfileFilters";
import { drilldownRows } from "./playerProfileDrilldown";
import PlayerPerformanceCharts from "./PlayerPerformanceCharts";
import {
  PlayerProfileFilters,
  PlayerProfileMetrics,
  HeadToHeadRecords,
  IndividualMatchHistory,
} from "./PlayerProfileSections";

export function summary(rows: readonly ScoreObservation[]) {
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

export default function PlayerProfileScreen() {
  const {
    profile,
    error,
    session,
    setSession,
    team,
    setTeam,
    skill,
    setSkill,
    opponentSkill,
    setOpponentSkill,
    drill,
    setDrill,
    historyRef,
    openDrill,
    clearFilters,
  } = usePlayerProfile();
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
  const {
    level,
    levelSource,
    teams,
    sessions,
    teamOptions,
    stats,
    recent,
    rows,
    streakLength,
    headToHead,
    historyRows,
  } = profileModel({ profile, session, team, skill, opponentSkill, drill });
  return (
    <div className="apa-player-profile">
      <Link className="apa-profile-back" to="/players">
        ‹ Back to players
      </Link>
      <>
        <header className="apa-team-title">
          <h1>{profile.name}</h1>
          <div className="apa-profile-overview">
            <span className="apa-profile-level">{level == null ? "SL —" : "SL " + level}</span>
            <div>
              <strong>{teams.join(" · ") || "No imported memberships"}</strong>
              <p className="apa-muted">
                {levelSource} · APA alias {profile.alias_external_id}
              </p>
            </div>
          </div>
          <p className="apa-muted">Imported results only. Missing history is not a loss.</p>
        </header>
      </>
      <ProfilePerformanceOverview
        profile={profile}
        sessions={sessions}
        session={session}
        setSession={setSession}
        setDrill={setDrill}
        team={team}
        setTeam={setTeam}
        teamOptions={teamOptions}
        skill={skill}
        setSkill={setSkill}
        opponentSkill={opponentSkill}
        setOpponentSkill={setOpponentSkill}
        clearFilters={clearFilters}
        stats={stats}
        openDrill={openDrill}
      />
      <RecentPlayerForm recent={recent} rows={rows} streakLength={streakLength} />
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

function profileModel({
  profile,
  session,
  team,
  skill,
  opponentSkill,
  drill,
}: {
  profile: PlayerProfile;
  session: string;
  team: string;
  skill: string;
  opponentSkill: string;
  drill: ProfileDrill | null;
}) {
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
  const level =
    profile.skill_level === undefined
      ? profile.scores.find((row) => Number.isInteger(row.skill_level))?.skill_level
      : profile.skill_level;
  let levelSource =
    profile.skill_level_source === "roster"
      ? "Latest synchronized roster skill level"
      : "Last recorded match skill level";
  if (level == null) {
    levelSource = "Skill level unavailable";
  }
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
  return {
    level,
    levelSource,
    teams,
    sessions,
    teamOptions,
    stats,
    recent,
    rows,
    streakLength,
    headToHead,
    historyRows,
  };
}

function usePlayerProfile() {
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
  return {
    profile,
    error,
    session,
    setSession,
    team,
    setTeam,
    skill,
    setSkill,
    opponentSkill,
    setOpponentSkill,
    drill,
    setDrill,
    historyRef,
    openDrill,
    clearFilters,
  };
}

function ProfilePerformanceOverview({
  profile,
  sessions,
  session,
  setSession,
  setDrill,
  team,
  setTeam,
  teamOptions,
  skill,
  setSkill,
  opponentSkill,
  setOpponentSkill,
  clearFilters,
  stats,
  openDrill,
}: {
  profile: PlayerProfile;
  sessions: [string, import("../types/apa.ts").Nullable<string> | undefined][];
  session: string;
  setSession: import("react").Dispatch<import("react").SetStateAction<string>>;
  setDrill: import("react").Dispatch<import("react").SetStateAction<ProfileDrill | null>>;
  team: string;
  setTeam: import("react").Dispatch<import("react").SetStateAction<string>>;
  teamOptions: [string, ScoreObservation | import("../types/apaAnalytics.ts").PlayerMembership][];
  skill: string;
  setSkill: import("react").Dispatch<import("react").SetStateAction<string>>;
  opponentSkill: string;
  setOpponentSkill: import("react").Dispatch<import("react").SetStateAction<string>>;
  clearFilters: () => void;
  stats: { points: number; ppm: string; played: number; wins: number; losses: number; rate: string };
  openDrill: ProfileDrillHandler;
}) {
  return (
    <section className="apa-card">
      <h2>Performance overview</h2>
      <p className="apa-muted">
        {profile.scores.length} imported individual results across {sessions.length} known sessions. Coverage is limited
        to imported history.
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
  );
}

function RecentPlayerForm({
  recent,
  rows,
  streakLength,
}: Pick<ReturnType<typeof profileModel>, "recent" | "rows" | "streakLength">) {
  return (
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
  );
}
