import type { DirectoryPlayer } from "../types/apaAnalytics.ts";
import { useEffect, useState } from "react";
import { PlayerDirectoryFilters, PlayerDirectoryResults } from "./PlayerDirectorySections";

export default function PlayerDirectoryScreen() {
  const { players, ownTeamIds, error } = useDirectoryPlayers();
  const [scope, setScope] = useState("own");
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
  if (error) {
    return <p role="alert">{error}</p>;
  }
  if (!players) {
    return <p role="status">Loading players…</p>;
  }
  const {
    sessions,
    teams,
    memberships,
    rows,
    scopedPlayers,
    sortDirection,
    sortArrow,
    visible,
    pageSize,
    activePage,
    pages,
  } = directoryModel({ ownTeamIds, scope, players, query, skill, team, session, sort, direction, page });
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
        By default, show players from your connected teams. Switch to all imported players to scout opponents. Skill
        levels use the latest synchronized roster when available, otherwise the last imported match. Statistics are
        career-wide imported results; filters select players, not their contributing matches.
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

function directoryModel({
  ownTeamIds,
  scope,
  players,
  query,
  skill,
  team,
  session,
  sort,
  direction,
  page,
}: {
  ownTeamIds: string[];
  scope: string;
  players: DirectoryPlayer[];
  query: string;
  skill: string;
  team: string;
  session: string;
  sort: string;
  direction: string;
  page: number;
}) {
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
  const sortDirection: "ascending" | "descending" = ascending ? "ascending" : "descending";
  const sortArrow: " ↑" | " ↓" = ascending ? " ↑" : " ↓";
  rows.sort((a, b) => {
    if (sort === "name") {
      return a.name.localeCompare(b.name) * (direction === "asc" ? -1 : 1);
    }
    if (sort !== "played" && Boolean(a.played) !== Boolean(b.played)) {
      return a.played ? -1 : 1;
    }
    return (metric(b) - metric(a)) * (direction === "asc" ? -1 : 1) || a.name.localeCompare(b.name);
  });
  const pageSize = 25 as const;
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const activePage = Math.min(page, pages);
  const visible = rows.slice((activePage - 1) * pageSize, activePage * pageSize);
  return {
    sessions,
    teams,
    memberships,
    rows,
    scopedPlayers,
    sortDirection,
    sortArrow,
    visible,
    pageSize,
    activePage,
    pages,
  };
}

function useDirectoryPlayers() {
  const [players, setPlayers] = useState<DirectoryPlayer[] | null>(null);
  const [ownTeamIds, setOwnTeamIds] = useState<string[]>([]);
  const [error, setError] = useState("");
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
  return { players, ownTeamIds, error };
}
