import type { DirectoryPlayer } from "../types/apaAnalytics.ts";
import { Link } from "react-router-dom";

export function PlayerDirectoryFilters({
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

export function PlayerDirectoryResults({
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

type DirectoryFilterControlsProps = {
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
};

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
}: DirectoryFilterControlsProps) {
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
        Skill level (latest available)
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
              ["SL", null],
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
                <span
                  className="apa-team-skill"
                  data-level={player.skill_level ?? "unknown"}
                  title={player.skill_level_source === "roster" ? "Latest synchronized roster" : "Last recorded match"}
                >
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
