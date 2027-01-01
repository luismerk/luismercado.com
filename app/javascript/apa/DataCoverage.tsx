import type { LeagueSnapshot, RosterPlayer } from "../types/apa.ts";
import type { OpponentCoverage, CoverageMatch } from "../types/apaSync.ts";
import PlayerHistoryCoverageTable from "./PlayerHistoryCoverageTable";
import { useState } from "react";
import { Link } from "react-router-dom";

type DataCoverageProps = {
  snapshot: LeagueSnapshot;
  coverage: OpponentCoverage;
  syncing: boolean;
  onTeams: () => void;
  onHistory: () => void;
  onRetry: () => void;
  onMatch: (match: CoverageMatch) => void;
  onPartial: () => void;
};

export default function DataCoverage({
  snapshot,
  coverage,
  syncing,
  onTeams,
  onHistory,
  onRetry,
  onMatch,
  onPartial,
}: DataCoverageProps) {
  const [onlyGaps, setOnlyGaps] = useState(true);
  const data = snapshot.data_coverage;
  if (!data) {
    return null;
  }
  const { players, missing } = rosterHistoryCoverage(snapshot);
  return (
    <section className="apa-card apa-team-coverage">
      <h2>Data coverage</h2>
      <p className="apa-muted">
        Coverage of known records, not all APA history. Byes, future matches and confirmed forfeit-only matches are
        excluded from historical score gaps; partial imports may reflect forfeits or incomplete play.
      </p>
      <div className="apa-team-summary">
        {[
          ["Opponent rosters", coverage.ready + "/" + coverage.total],
          ["Roster players with history", players.size - missing.length + "/" + players.size],
          ["Historical scores", data.imported_matches + "/" + data.eligible_matches],
          ["Missing schedules", data.missing_schedules.length],
          ["Scheduled byes", data.bye_matches ?? 0],
          ["Confirmed forfeit-only matches", data.forfeit_only_matches ?? 0],
          ["Partial score imports", data.partial_matches],
        ].map(([label, value]) => (
          <div key={label}>
            <small>{label}</small>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      {snapshot.sync_available && (
        <div className="apa-roster-actions apa-coverage-actions">
          <button disabled={syncing} onClick={onTeams}>
            Fill roster gaps
          </button>
          <button disabled={syncing} onClick={onHistory}>
            Fill history gaps
          </button>
          <button disabled={syncing} className="apa-secondary" onClick={onRetry}>
            Retry unresolved scores
          </button>
        </div>
      )}
      <details open={coverage.missing.length > 0}>
        <summary>Missing opponent rosters ({coverage.missing.length})</summary>
        {coverage.missing.length ? (
          <p>{[...new Set(coverage.missing.map((p) => p.name))].join(", ")}</p>
        ) : (
          <p>No known upcoming roster gaps.</p>
        )}
      </details>
      <details>
        <summary>Roster players without imported results ({missing.length})</summary>
        <ul>
          {missing.map((p, i) => (
            <li key={i}>
              {p.alias_external_id ? (
                <Link to={"/players/" + encodeURIComponent(p.alias_external_id)}>{p.name}</Link>
              ) : (
                p.name
              )}
              {!p.alias_external_id ? " · identity unavailable" : ""}
            </li>
          ))}
        </ul>
        <p className="apa-muted">No imported results does not establish that a player has played before.</p>
      </details>
      {data.player_coverage && <PlayerHistoryCoverageTable players={data.player_coverage} />}
      <MissingOpponentRosters onlyGaps={onlyGaps} setOnlyGaps={setOnlyGaps} data={data} />
      <details>
        <summary>Missing team schedules ({data.missing_schedules.length})</summary>
        <ul>
          {data.missing_schedules.map((t) => (
            <li key={t.id}>
              {t.name} · {t.session}
            </li>
          ))}
        </ul>
      </details>
      <PartialMatchCoverage data={data} snapshot={snapshot} syncing={syncing} onPartial={onPartial} onMatch={onMatch} />
      <UnresolvedMatchCoverage data={data} snapshot={snapshot} syncing={syncing} onMatch={onMatch} />
    </section>
  );
}

function MissingOpponentRosters({
  onlyGaps,
  setOnlyGaps,
  data,
}: {
  onlyGaps: boolean;
  setOnlyGaps: import("react").Dispatch<import("react").SetStateAction<boolean>>;
  data: import("../types/apaSync.ts").DataCoverageResult;
}) {
  return (
    <details>
      <summary>Session score coverage</summary>
      <label>
        <input type="checkbox" checked={onlyGaps} onChange={(e) => setOnlyGaps(e.target.checked)} /> Only sessions with
        score gaps
      </label>
      <div className="apa-coverage-table-wrap">
        <table className="apa-scout-table">
          <thead>
            <tr>
              <th>Session</th>
              <th>Imported / eligible</th>
              <th>Missing</th>
              <th>Failed</th>
            </tr>
          </thead>
          <tbody>
            {data.sessions
              .filter((s) => !onlyGaps || s.imported < s.eligible)
              .map((s) => (
                <tr key={s.id}>
                  <td>{s.name}</td>
                  <td>
                    {s.imported}/{s.eligible}
                  </td>
                  <td>{s.eligible - s.imported}</td>
                  <td>{s.failed}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

function PartialMatchCoverage({
  data,
  snapshot,
  syncing,
  onPartial,
  onMatch,
}: {
  data: import("../types/apaSync.ts").DataCoverageResult;
  snapshot: LeagueSnapshot;
  syncing: boolean;
  onPartial: () => void;
  onMatch: (match: CoverageMatch) => void;
}) {
  return (
    <details>
      <summary>Partial score imports ({data.partial_matches})</summary>
      {snapshot.sync_available && (
        <button type="button" disabled={syncing || !data.partial_matches} onClick={onPartial}>
          Recover all partial imports
        </button>
      )}
      <p className="apa-muted">
        Retry one match to retrieve missing positions. Existing results are preserved; a retry may return no additional
        valid scores. Missing positions may be legitimate forfeits.
      </p>
      <div className="apa-coverage-table-wrap">
        <table className="apa-scout-table">
          <thead>
            <tr>
              <th>Match</th>
              <th>Session</th>
              <th>Imported positions</th>
              <th>Last attempt</th>
              {snapshot.sync_available && <th>Action</th>}
            </tr>
          </thead>
          <tbody>
            {(data.partial_details || []).map((m) => (
              <tr key={m.id}>
                <td>
                  {m.home} vs {m.away}
                </td>
                <td>{m.session}</td>
                <td>{m.imported_positions}/5</td>
                <td>
                  {m.failure?.replaceAll("_", " ") ||
                    (m.attempted_at ? new Date(m.attempted_at).toLocaleString() : "Not attempted")}
                </td>
                {snapshot.sync_available && (
                  <td>
                    <button disabled={syncing} className="apa-secondary" onClick={() => onMatch(m)}>
                      Recover missing positions
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

function UnresolvedMatchCoverage({
  data,
  snapshot,
  syncing,
  onMatch,
}: {
  data: import("../types/apaSync.ts").DataCoverageResult;
  snapshot: LeagueSnapshot;
  syncing: boolean;
  onMatch: (match: CoverageMatch) => void;
}) {
  return (
    <details>
      <summary>Unresolved matches ({data.pending_matches})</summary>
      <p className="apa-muted">Showing up to 100 most recent unresolved matches.</p>
      <div className="apa-coverage-table-wrap">
        <table className="apa-scout-table">
          <thead>
            <tr>
              <th>Match</th>
              <th>Session</th>
              <th>Date</th>
              <th>Status</th>
              {snapshot.sync_available && <th>Action</th>}
            </tr>
          </thead>
          <tbody>
            {data.unresolved_matches.map((m) => (
              <tr key={m.id}>
                <td>
                  {m.home} vs {m.away}
                </td>
                <td>{m.session}</td>
                <td>{m.starts_at ? new Date(m.starts_at).toLocaleDateString() : "Unknown"}</td>
                <td>
                  {m.failure?.replaceAll("_", " ") ||
                    (m.attempted_at ? "Awaiting finalized scores / retry" : "Not attempted")}
                </td>
                {snapshot.sync_available && (
                  <td>
                    <button disabled={syncing} className="apa-secondary" onClick={() => onMatch(m)}>
                      Retry match
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

function rosterHistoryCoverage(snapshot: LeagueSnapshot) {
  const scores = Object.values(snapshot.history_evidence || {}).flatMap((entry) => entry.scores || []);
  const aliases = new Set(scores.map((row) => String(row.alias_external_id)));
  const players = new Map<string, RosterPlayer>();
  for (const team of (snapshot.teams || []).filter((t) => t.in_latest_sync)) {
    for (const roster of [team, ...Object.values(team.opponent_rosters || {})]) {
      for (const player of roster.players || []) {
        const key = player.alias_external_id ? "alias:" + player.alias_external_id : "member:" + player.external_id;
        players.set(key, player);
      }
    }
  }
  const missing = [...players.values()].filter(
    (p) => !p.alias_external_id || !aliases.has(String(p.alias_external_id)),
  );
  return { players, missing };
}
