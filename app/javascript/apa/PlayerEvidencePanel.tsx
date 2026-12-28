import type { EvidenceMap, SnapshotTeam, RosterPlayer } from "../types/apa.ts";
import { useMemo, useState } from "react";
import { auditPlayerEvidence, type AuditPlayer } from "./playerEvidenceAudit";
const skills = [2, 3, 4, 5, 6, 7];
const date = (n: number | null) => (n === null ? "—" : new Date(n).toLocaleDateString());
export default function PlayerEvidencePanel({
  history,
  roster,
  storedPlayers,
}: {
  history?: EvidenceMap;
  roster?: readonly Pick<SnapshotTeam, "name" | "players">[];
  storedPlayers?: readonly RosterPlayer[];
}) {
  const players = useMemo(() => auditPlayerEvidence(history, roster, storedPlayers), [history, roster, storedPlayers]);
  const [scope, setScope] = useState("roster");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState("");
  const [page, setPage] = useState(0);
  const filtered = players.filter(
    (p) =>
      (scope === "all" || p.roster.length) &&
      String(p.name || "")
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  const current = players.find((p) => p.alias === selected);
  const buckets: [string, (player: (typeof players)[number]) => boolean][] = [
    ["0", (p) => p.total === 0],
    ["1–4", (p) => p.total >= 1 && p.total <= 4],
    ["5–9", (p) => p.total >= 5 && p.total <= 9],
    ["10+", (p) => p.total >= 10],
  ];
  const unidentified = (roster || []).reduce(
    (n, t) => n + (t.players || []).filter((p) => !p.alias_external_id).length,
    0,
  );
  return (
    <PlayerEvidenceContent
      players={players}
      buckets={buckets}
      unidentified={unidentified}
      scope={scope}
      setScope={setScope}
      setPage={setPage}
      query={query}
      setQuery={setQuery}
      filtered={filtered}
      page={page}
      setSelected={setSelected}
      current={current}
    />
  );
}

function PlayerCoverageTable({
  filtered,
  page,
  setSelected,
}: {
  filtered: AuditPlayer[];
  page: number;
  setSelected: import("react").Dispatch<import("react").SetStateAction<string>>;
}) {
  return (
    <div className="apa-projection-scroll">
      <table className="apa-ranking-table">
        <thead>
          <tr>
            <th>Player</th>
            <th>Total</th>
            <th>Roster SL / relevant results</th>
            <th>First</th>
            <th>Latest</th>
          </tr>
        </thead>
        <tbody>
          {filtered.slice(page * 25, page * 25 + 25).map((p) => (
            <tr key={p.alias}>
              <td>
                <button type="button" className="apa-secondary" onClick={() => setSelected(p.alias)}>
                  {p.name || p.alias}
                </button>
              </td>
              <td>{p.total}</td>
              <td>
                {p.roster.map((r, i) => (
                  <div key={i}>
                    {r.team}: {r.skill ?? "Unknown"} / {r.relevant ?? "—"}
                  </div>
                ))}
              </td>
              <td>{date(p.first)}</td>
              <td>{date(p.last)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PlayerEvidenceGroups({ current }: { current: AuditPlayer }) {
  return (
    <div className="apa-projection-scroll">
      <table className="apa-ranking-table">
        <thead>
          <tr>
            <th>Own SL</th>
            {skills.map((s) => (
              <th key={s}>vs {s}</th>
            ))}
            <th>Total</th>
          </tr>
        </thead>
        <tbody>
          {skills.map((s) => (
            <tr key={s}>
              <th>{s}</th>
              {skills.map((o) => (
                <td key={o}>{current.byPair[JSON.stringify([s, o])] || 0}</td>
              ))}
              <td>{current.bySkill[s] || 0}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type PlayerEvidenceContentProps = {
  players: AuditPlayer[];
  buckets: [string, (player: AuditPlayer) => boolean][];
  unidentified: number;
  scope: string;
  setScope: import("react").Dispatch<import("react").SetStateAction<string>>;
  setPage: import("react").Dispatch<import("react").SetStateAction<number>>;
  query: string;
  setQuery: import("react").Dispatch<import("react").SetStateAction<string>>;
  filtered: AuditPlayer[];
  page: number;
  setSelected: import("react").Dispatch<import("react").SetStateAction<string>>;
  current: AuditPlayer | undefined;
};

function PlayerEvidenceContent({
  players,
  buckets,
  unidentified,
  scope,
  setScope,
  setPage,
  query,
  setQuery,
  filtered,
  page,
  setSelected,
  current,
}: PlayerEvidenceContentProps) {
  return (
    <section className="apa-card apa-strategy-analysis">
      <h2>Player evidence coverage</h2>
      <p className="apa-muted">
        Eligible normalized results, grouped by verified player alias. Roster skill levels reflect teams in the latest
        saved league sync, not live APA data. Historical team results remain included.
      </p>
      <EvidenceCoverageSummary players={players} buckets={buckets} unidentified={unidentified} />
      <label>
        Scope{" "}
        <select
          value={scope}
          onChange={(e) => {
            setScope(e.target.value);
            setPage(0);
          }}
        >
          <option value="roster">Latest synced team rosters</option>
          <option value="all">All identified players</option>
        </select>
      </label>{" "}
      <label>
        Search players{" "}
        <input
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(0);
          }}
        />
      </label>
      <PlayerCoverageTable filtered={filtered} page={page} setSelected={setSelected} />
      <p>
        {filtered.length} players · Page {page + 1} of {Math.max(1, Math.ceil(filtered.length / 25))}{" "}
        <button type="button" disabled={!page} onClick={() => setPage((p) => p - 1)}>
          Previous
        </button>{" "}
        <button type="button" disabled={(page + 1) * 25 >= filtered.length} onClick={() => setPage((p) => p + 1)}>
          Next
        </button>
      </p>
      {current && (
        <>
          <h3>{current.name} — skill-level evidence</h3>
          <p className="apa-muted">Rows: player's historical skill. Columns: opponent's historical skill.</p>
          <PlayerEvidenceGroups current={current} />
        </>
      )}
    </section>
  );
}

function EvidenceCoverageSummary({
  players,
  buckets,
  unidentified,
}: {
  players: AuditPlayer[];
  buckets: [string, (player: AuditPlayer) => boolean][];
  unidentified: number;
}) {
  return (
    <>
      <p>
        {players.length} identified players · {players.filter((p) => p.total > 0).length} with results ·{" "}
        {players.reduce((n, p) => n + p.total, 0)} match appearances
      </p>
      <div className="apa-projection-scroll">
        <table className="apa-ranking-table">
          <thead>
            <tr>
              <th>Historical matches</th>
              <th>Players</th>
            </tr>
          </thead>
          <tbody>
            {buckets.map(([label, test]) => (
              <tr key={label}>
                <td>{label}</td>
                <td>{players.filter(test).length}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        Roster players with fewer than five results at a known current skill:{" "}
        {players.filter((p) => p.roster.some((r) => r.relevant !== null && r.relevant < 5)).length}. Unlinked roster
        entries: {unidentified}.
      </p>
      <p>
        Roster players with no eligible results:{" "}
        {players
          .filter((p) => p.roster.length && p.total === 0)
          .map((p) => p.name || p.alias)
          .join(", ") || "None"}
        . Absence of results does not establish an import failure.
      </p>
      <p className="apa-muted">
        Five is a descriptive low-evidence threshold, not a validated confidence cutoff. Unlinked entries are not
        matched by name.
      </p>
    </>
  );
}
