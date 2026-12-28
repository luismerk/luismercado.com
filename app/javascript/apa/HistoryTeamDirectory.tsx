import type { HistoryDirectoryTeam } from "../types/apaAnalytics.ts";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { sortHistoryTeams } from "./historyTeamSort";

function nextDirection(previous: { key: string; direction: string }, key: string) {
  if (previous.key === key) {
    return previous.direction === "asc" ? "desc" : "asc";
  }
  return key === "team" ? "asc" : "desc";
}
export default function HistoryTeamDirectory() {
  const [teams, setTeams] = useState<HistoryDirectoryTeam[] | null>(null);
  const [error, setError] = useState("");
  const [scope, setScope] = useState("divisions");
  const [query, setQuery] = useState("");
  const [session, setSession] = useState("");
  const [sort, setSort] = useState({ key: "session", direction: "desc" });
  const changeSort = (key: string) =>
    setSort((previous) => ({
      key,
      direction: nextDirection(previous, key),
    }));
  const sortDirection = sort.direction === "asc" ? "ascending" : "descending";
  const sortArrow = sort.direction === "asc" ? "↑" : "↓";
  const [page, setPage] = useState(1);
  useEffect(() => setPage(1), [query, session, scope, sort]);
  useEffect(() => {
    const abort = new AbortController();
    fetch("/api/history-teams", { signal: abort.signal, headers: { Accept: "application/json" } })
      .then(async (response) => {
        const data: { teams: HistoryDirectoryTeam[]; error?: string } = await response.json();
        if (!response.ok) {
          throw new Error(data.error || "Unable to load teams.");
        }
        return data.teams;
      })
      .then((data) => {
        if (!abort.signal.aborted) {
          setTeams(data);
        }
      })
      .catch((err) => {
        if (!abort.signal.aborted) {
          setError(err.message);
        }
      });
    return () => abort.abort();
  }, []);
  if (error) {
    return <p role="alert">{error}</p>;
  }
  if (!teams) {
    return <p role="status">Loading imported teams…</p>;
  }
  const completed = teams.filter((team) => team.session_completed === true);
  const scoped = scope === "divisions" ? completed.filter((team) => team.in_my_divisions === true) : completed;
  const sessions = [
    ...new Map(
      scoped.map((team) => [team.session_external_id, [team.session_name, team.session_year] as const]),
    ).entries(),
  ].sort((a, b) => (b[1][1] || 0) - (a[1][1] || 0) || Number(b[0]) - Number(a[0]));
  const rows = sortHistoryTeams(
    scoped.filter(
      (team) =>
        team.name.toLowerCase().includes(query.trim().toLowerCase()) &&
        (!session || String(team.session_external_id) === session),
    ),
    sort.key,
    sort.direction,
  );
  const pages = Math.max(1, Math.ceil(rows.length / 25));
  const active = Math.min(page, pages);
  const visible = rows.slice((active - 1) * 25, active * 25);
  return (
    <HistoryDirectoryContent
      setQuery={setQuery}
      setSession={setSession}
      setPage={setPage}
      scope={scope}
      setScope={setScope}
      query={query}
      session={session}
      sessions={sessions}
      rows={rows}
      scoped={scoped}
      sort={sort}
      sortDirection={sortDirection}
      changeSort={changeSort}
      sortArrow={sortArrow}
      visible={visible}
      active={active}
      pages={pages}
    />
  );
}

function TeamDirectoryFilters({
  scope,
  setScope,
  setSession,
  query,
  setQuery,
  session,
  sessions,
}: {
  scope: string;
  setScope: import("react").Dispatch<import("react").SetStateAction<string>>;
  setSession: import("react").Dispatch<import("react").SetStateAction<string>>;
  query: string;
  setQuery: import("react").Dispatch<import("react").SetStateAction<string>>;
  session: string;
  sessions: [string, readonly [string, number]][];
}) {
  return (
    <div className="apa-evidence-filters">
      <label>
        Team scope
        <select
          value={scope}
          onChange={(event) => {
            setScope(event.target.value);
            setSession("");
          }}
        >
          <option value="divisions">My divisions</option>
          <option value="all">All imported teams</option>
        </select>
      </label>
      <label>
        Team name
        <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} />
      </label>
      <label>
        Session
        <select value={session} onChange={(event) => setSession(event.target.value)}>
          <option value="">All completed sessions</option>
          {sessions.map(([id, [name, year]]) => (
            <option key={id} value={id}>
              {name}
              {year && !String(name).includes(String(year)) ? " · " + year : ""}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

function TeamDirectoryTable({
  sort,
  sortDirection,
  changeSort,
  sortArrow,
  visible,
}: {
  sort: { key: string; direction: string };
  sortDirection: "ascending" | "descending";
  changeSort: (key: string) => void;
  sortArrow: "↑" | "↓";
  visible: HistoryDirectoryTeam[];
}) {
  return (
    <div className="apa-stat-table-wrap" tabIndex={0} aria-label="Imported teams">
      <table className="apa-scout-table">
        <thead>
          <tr>
            {[
              ["team", "Team"],
              ["session", "Session"],
            ].map(([key, label]) => (
              <th key={key} scope="col" aria-sort={sort.key === key ? sortDirection : "none"}>
                <button type="button" className="apa-directory-sort" onClick={() => changeSort(key)}>
                  {label} {sort.key === key ? sortArrow : "↕"}
                </button>
              </th>
            ))}
            <th>Results</th>
          </tr>
        </thead>
        <tbody>
          {visible.map((team) => (
            <tr key={team.external_id}>
              <th scope="row">
                <Link to={"/history/teams/" + encodeURIComponent(team.external_id)}>{team.name}</Link>
              </th>
              <td>
                {team.session_name}
                {team.session_year && !String(team.session_name).includes(String(team.session_year))
                  ? " · " + team.session_year
                  : ""}
              </td>
              <td>
                <Link to={"/history/teams/" + encodeURIComponent(team.external_id)}>
                  {team.schedule_imported ? "View matches" : "View available history"}
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function HistoryDirectoryContent({
  setQuery,
  setSession,
  setPage,
  scope,
  setScope,
  query,
  session,
  sessions,
  rows,
  scoped,
  sort,
  sortDirection,
  changeSort,
  sortArrow,
  visible,
  active,
  pages,
}: {
  setQuery: import("react").Dispatch<import("react").SetStateAction<string>>;
  setSession: import("react").Dispatch<import("react").SetStateAction<string>>;
  setPage: import("react").Dispatch<import("react").SetStateAction<number>>;
  scope: string;
  setScope: import("react").Dispatch<import("react").SetStateAction<string>>;
  query: string;
  session: string;
  sessions: [string, readonly [string, number]][];
  rows: HistoryDirectoryTeam[];
  scoped: HistoryDirectoryTeam[];
  sort: { key: string; direction: string };
  sortDirection: "ascending" | "descending";
  changeSort: (key: string) => void;
  sortArrow: "↑" | "↓";
  visible: HistoryDirectoryTeam[];
  active: number;
  pages: number;
}) {
  return (
    <section className="apa-card apa-player-directory">
      <div className="apa-directory-heading">
        <h2>Completed session history</h2>
        <button
          type="button"
          onClick={() => {
            setQuery("");
            setSession("");
            setPage(1);
          }}
        >
          Clear filters
        </button>
      </div>
      <p className="apa-muted">
        Explore completed sessions. Current and upcoming fixtures are available on the Matches page.
      </p>
      <TeamDirectoryFilters
        scope={scope}
        setScope={setScope}
        setSession={setSession}
        query={query}
        setQuery={setQuery}
        session={session}
        sessions={sessions}
      />
      <p className="apa-muted">
        {rows.length} of {scoped.length} teams
      </p>
      <TeamDirectoryTable
        sort={sort}
        sortDirection={sortDirection}
        changeSort={changeSort}
        sortArrow={sortArrow}
        visible={visible}
      />
      {!rows.length && (
        <p>
          No completed sessions match these filters. Select All imported teams to browse outside verified divisions.
        </p>
      )}
      {rows.length > 25 && (
        <div className="apa-directory-pagination">
          <button type="button" disabled={active === 1} onClick={() => setPage(active - 1)}>
            Previous
          </button>
          <span>
            {(active - 1) * 25 + 1}–{Math.min(active * 25, rows.length)} of {rows.length}
          </span>
          <button type="button" disabled={active === pages} onClick={() => setPage(active + 1)}>
            Next
          </button>
        </div>
      )}
    </section>
  );
}
