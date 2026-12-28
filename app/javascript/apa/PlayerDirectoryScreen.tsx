import type { DirectoryPlayer } from "../types/apaAnalytics.ts";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

export default function PlayerDirectoryScreen() {
  const [players, setPlayers] = useState<DirectoryPlayer[] | null>(null);
  const [ownTeamIds, setOwnTeamIds] = useState<string[]>([]);
  const [scope, setScope] = useState("own");
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [team, setTeam] = useState("");
  const [session, setSession] = useState("");
  const [skill, setSkill] = useState("");
  const [sort, setSort] = useState("name");
  const [page, setPage] = useState(1);
  const [direction, setDirection] = useState("desc");
  useEffect(() => {
    setPage(1);
  }, [scope, query, team, session, skill, sort, direction]);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/players", { signal: controller.signal, headers: { Accept: "application/json" } })
      .then(async (response) => {
        const data: { players: DirectoryPlayer[]; own_team_ids?: string[]; error?: string } = await response.json();
        if (!response.ok) {
          throw new Error(data.error || "Unable to load players.");
        }
        return data;
      })
      .then((data) => {
        if (!controller.signal.aborted) {
          setPlayers(data.players);
          setOwnTeamIds(data.own_team_ids || []);
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setError(err.message);
        }
      });
    return () => controller.abort();
  }, []);
  if (error) {
    return <p role="alert">{error}</p>;
  }
  if (!players) {
    return <p role="status">Loading players…</p>;
  }
  const ownIds = new Set(ownTeamIds.map(String));
  const scopedPlayers =
    scope === "own"
      ? players.filter((player) => player.memberships.some((row) => ownIds.has(String(row.team_external_id))))
      : players;
  const memberships = scopedPlayers
    .flatMap((player) => player.memberships)
    .filter((row) => scope !== "own" || ownIds.has(String(row.team_external_id)));
  const teams = [
    ...new Map(memberships.map((row) => [row.team_external_id, row.team_name + " · " + row.session_name])).entries(),
  ].sort((a, b) => a[1].localeCompare(b[1]));
  const sessions = [...new Map(memberships.map((row) => [row.session_external_id, row.session_name])).entries()].sort(
    (a, b) => Number(b[0]) - Number(a[0]),
  );
  const rows = scopedPlayers.filter(
    (player) =>
      player.name.toLowerCase().includes(query.trim().toLowerCase()) &&
      (!skill || String(player.skill_level ?? "unknown") === skill) &&
      ((!team && !session) ||
        player.memberships.some(
          (row) =>
            (scope !== "own" || ownIds.has(String(row.team_external_id))) &&
            (!team || row.team_external_id === team) &&
            (!session || row.session_external_id === session),
        )),
  );
  function metric(player: DirectoryPlayer) {
    if (sort === "played") {
      return player.played;
    }
    if (!player.played) {
      return -1;
    }
    return sort === "win" ? player.wins / player.played : player.points / player.played;
  }
  const ascending = sort === "name" ? direction === "desc" : direction === "asc";
  const sortDirection = ascending ? "ascending" : "descending";
  const sortArrow = ascending ? " ↑" : " ↓";
  rows.sort((a, b) => {
    if (sort === "name") {
      return a.name.localeCompare(b.name) * (direction === "asc" ? -1 : 1);
    }
    if (sort !== "played" && Boolean(a.played) !== Boolean(b.played)) {
      return a.played ? -1 : 1;
    }
    return (metric(b) - metric(a)) * (direction === "asc" ? -1 : 1) || a.name.localeCompare(b.name);
  });
  const pageSize = 25;
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const activePage = Math.min(page, pages);
  const visible = rows.slice((activePage - 1) * pageSize, activePage * pageSize);
  const changeSort = (key: string) => {
    if (sort === key) {
      setDirection((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSort(key);
      setDirection("desc");
    }
  };
  return (
    <div className="apa-player-directory">
      <h1>Players</h1>
      <p className="apa-muted">
        By default, show players from your connected teams. Switch to all imported players to scout opponents.
        Statistics are career-wide imported results; filters select players, not their contributing matches.
      </p>
      <PlayerDirectoryFilters
        setQuery={setQuery}
        setTeam={setTeam}
        setSession={setSession}
        setSkill={setSkill}
        setSort={setSort}
        setDirection={setDirection}
        setPage={setPage}
        scope={scope}
        setScope={setScope}
        query={query}
        session={session}
        sessions={sessions}
        team={team}
        teams={teams}
        memberships={memberships}
        skill={skill}
      />
      <PlayerDirectoryResults
        rows={rows}
        scopedPlayers={scopedPlayers}
        sort={sort}
        sortDirection={sortDirection}
        changeSort={changeSort}
        sortArrow={sortArrow}
        visible={visible}
        pageSize={pageSize}
        activePage={activePage}
        setPage={setPage}
        pages={pages}
        scope={scope}
        ownTeamIds={ownTeamIds}
      />
    </div>
  );
}

function PlayerDirectoryFilters({
  setQuery,
  setTeam,
  setSession,
  setSkill,
  setSort,
  setDirection,
  setPage,
  scope,
  setScope,
  query,
  session,
  sessions,
  team,
  teams,
  memberships,
  skill,
}: {
  setQuery: import("react").Dispatch<import("react").SetStateAction<string>>;
  setTeam: import("react").Dispatch<import("react").SetStateAction<string>>;
  setSession: import("react").Dispatch<import("react").SetStateAction<string>>;
  setSkill: import("react").Dispatch<import("react").SetStateAction<string>>;
  setSort: import("react").Dispatch<import("react").SetStateAction<string>>;
  setDirection: import("react").Dispatch<import("react").SetStateAction<string>>;
  setPage: import("react").Dispatch<import("react").SetStateAction<number>>;
  scope: string;
  setScope: import("react").Dispatch<import("react").SetStateAction<string>>;
  query: string;
  session: string;
  sessions: [string, string][];
  team: string;
  teams: [string, string][];
  memberships: import("../types/apaAnalytics.ts").PlayerMembership[];
  skill: string;
}) {
  return (
    <section className="apa-card apa-player-filters">
      <div className="apa-directory-heading">
        <h2>Find players</h2>
        <button
          type="button"
          onClick={() => {
            setQuery("");
            setTeam("");
            setSession("");
            setSkill("");
            setSort("name");
            setDirection("desc");
            setPage(1);
          }}
        >
          Clear filters
        </button>
      </div>
      <DirectoryFilterControls
        scope={scope}
        setScope={setScope}
        setTeam={setTeam}
        setSession={setSession}
        query={query}
        setQuery={setQuery}
        session={session}
        sessions={sessions}
        team={team}
        teams={teams}
        memberships={memberships}
        skill={skill}
        setSkill={setSkill}
      />
    </section>
  );
}

function PlayerDirectoryResults({
  rows,
  scopedPlayers,
  sort,
  sortDirection,
  changeSort,
  sortArrow,
  visible,
  pageSize,
  activePage,
  setPage,
  pages,
  scope,
  ownTeamIds,
}: {
  rows: DirectoryPlayer[];
  scopedPlayers: DirectoryPlayer[];
  sort: string;
  sortDirection: "ascending" | "descending";
  changeSort: (key: string) => void;
  sortArrow: " ↑" | " ↓";
  visible: DirectoryPlayer[];
  pageSize: 25;
  activePage: number;
  setPage: import("react").Dispatch<import("react").SetStateAction<number>>;
  pages: number;
  scope: string;
  ownTeamIds: string[];
}) {
  return (
    <section className="apa-card apa-player-results">
      <h2>Player directory</h2>
      <p className="apa-muted" role="status">
        {rows.length} of {scopedPlayers.length} players · {rows.filter((row) => row.played > 0).length} with imported
        results
      </p>
      <DirectoryResultsTable
        sort={sort}
        sortDirection={sortDirection}
        changeSort={changeSort}
        sortArrow={sortArrow}
        visible={visible}
      />
      {rows.length > pageSize && (
        <div className="apa-directory-pagination">
          <button type="button" disabled={activePage === 1} onClick={() => setPage(activePage - 1)}>
            Previous
          </button>
          <span>
            {(activePage - 1) * pageSize + 1}–{Math.min(activePage * pageSize, rows.length)} of {rows.length}
          </span>
          <button type="button" disabled={activePage === pages} onClick={() => setPage(activePage + 1)}>
            Next
          </button>
        </div>
      )}
      {!rows.length && (
        <p>
          {scope === "own" && !ownTeamIds.length
            ? "No connected teams yet. Sync your teams or select All imported players."
            : "No players match these filters."}
        </p>
      )}
    </section>
  );
}

function DirectoryFilterControls({
  scope,
  setScope,
  setTeam,
  setSession,
  query,
  setQuery,
  session,
  sessions,
  team,
  teams,
  memberships,
  skill,
  setSkill,
}: {
  scope: string;
  setScope: import("react").Dispatch<import("react").SetStateAction<string>>;
  setTeam: import("react").Dispatch<import("react").SetStateAction<string>>;
  setSession: import("react").Dispatch<import("react").SetStateAction<string>>;
  query: string;
  setQuery: import("react").Dispatch<import("react").SetStateAction<string>>;
  session: string;
  sessions: [string, string][];
  team: string;
  teams: [string, string][];
  memberships: import("../types/apaAnalytics.ts").PlayerMembership[];
  skill: string;
  setSkill: import("react").Dispatch<import("react").SetStateAction<string>>;
}) {
  return (
    <div className="apa-evidence-filters">
      <label>
        Player scope
        <select
          value={scope}
          onChange={(event) => {
            setScope(event.target.value);
            setTeam("");
            setSession("");
          }}
        >
          <option value="own">My teams</option>
          <option value="all">All imported players</option>
        </select>
      </label>
      <label>
        Search name
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Player name"
        />
      </label>
      <label>
        Session
        <select
          value={session}
          onChange={(event) => {
            setSession(event.target.value);
            setTeam("");
          }}
        >
          <option value="">All sessions</option>
          {sessions.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Team
        <select value={team} onChange={(event) => setTeam(event.target.value)}>
          <option value="">{scope === "own" ? "All my teams" : "All teams"}</option>
          {teams
            .filter(
              ([id]) =>
                !session ||
                memberships.some((row) => row.team_external_id === id && row.session_external_id === session),
            )
            .map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
        </select>
      </label>
      <label>
        Last recorded match SL
        <select value={skill} onChange={(event) => setSkill(event.target.value)}>
          <option value="">All skill levels</option>
          {[2, 3, 4, 5, 6, 7].map((sl) => (
            <option key={sl}>{sl}</option>
          ))}
          <option value="unknown">Unknown</option>
        </select>
      </label>
    </div>
  );
}

function DirectoryResultsTable({
  sort,
  sortDirection,
  changeSort,
  sortArrow,
  visible,
}: {
  sort: string;
  sortDirection: "ascending" | "descending";
  changeSort: (key: string) => void;
  sortArrow: " ↑" | " ↓";
  visible: DirectoryPlayer[];
}) {
  return (
    <div className="apa-player-table-wrap">
      <table className="apa-scout-table">
        <thead>
          <tr>
            {[
              ["Player", "name"],
              ["Last SL", null],
              ["Played", "played"],
              ["Won", null],
              ["Win %", "win"],
              ["PPM", "ppm"],
            ].map(([label, key]) => (
              <th key={label} scope="col" aria-sort={key && sort === key ? sortDirection : undefined}>
                {key ? (
                  <button type="button" className="apa-directory-sort" onClick={() => changeSort(key)}>
                    {label}
                    {sort === key ? sortArrow : " ↕"}
                  </button>
                ) : (
                  label
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {visible.map((player) => (
            <tr key={player.alias_external_id}>
              <th scope="row">
                <Link to={"/players/" + encodeURIComponent(player.alias_external_id)}>{player.name}</Link>
              </th>
              <td>
                <span className="apa-team-skill" data-level={player.skill_level ?? "unknown"}>
                  {player.skill_level ?? "—"}
                </span>
              </td>
              <td>{player.played}</td>
              <td>{player.played ? player.wins : "—"}</td>
              <td>{player.played ? Math.round((1000 * player.wins) / player.played) / 10 + "%" : "—"}</td>
              <td>{player.played ? (player.points / player.played).toFixed(2) : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
