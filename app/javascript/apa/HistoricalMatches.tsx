import { matchOutcome } from "./homeDashboard";
import type { HistoricalTeamProfile, HistoricalMatch, HistoryDirectoryTeam } from "../types/apaAnalytics.ts";
import { isInteger, timestamp } from "../types/apa.ts";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
function summarizeResults(rows: { points: number; outcome: string }[]) {
  const played = rows.length;
  const points = rows.reduce((s, r) => s + r.points, 0);
  return {
    played,
    points,
    wins: rows.filter((r) => r.outcome === "W").length,
    losses: rows.filter((r) => r.outcome === "L").length,
    ties: rows.filter((r) => r.outcome === "T").length,
    average: played ? points / played : null,
  };
}

export function useHistoricalProfile(id: string | null | undefined) {
  const [state, setState] = useState<{ id?: string; profile?: HistoricalTeamProfile; error?: string }>({});
  useEffect(() => {
    if (!id) {
      return;
    }
    const abort = new AbortController();
    fetch("/api/history-teams/" + encodeURIComponent(id), {
      signal: abort.signal,
      headers: { Accept: "application/json" },
    })
      .then(async (r): Promise<HistoricalTeamProfile> => {
        if (!r.ok) {
          throw Error("Historical team unavailable.");
        }
        return r.json();
      })
      .then((profile) => {
        if (!abort.signal.aborted) {
          setState({ id, profile });
        }
      })
      .catch((e) => {
        if (!abort.signal.aborted) {
          setState({ id, error: e.message });
        }
      });
    return () => abort.abort();
  }, [id]);
  return state.id === id ? state : {};
}
export default function HistoricalMatches({ analytics = false }: { analytics?: boolean }) {
  const [teams, setTeams] = useState<HistoryDirectoryTeam[]>([]);
  const [name, setName] = useState("");
  const [id, setId] = useState("");
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");
  useEffect(() => {
    const abort = new AbortController();
    fetch("/api/history-teams", { signal: abort.signal, headers: { Accept: "application/json" } })
      .then(async (r): Promise<{ teams?: HistoryDirectoryTeam[] }> => {
        if (!r.ok) {
          throw Error("Unable to load sessions.");
        }
        return r.json();
      })
      .then((r) => {
        if (!abort.signal.aborted) {
          setTeams(r.teams || []);
        }
      })
      .catch((e) => {
        if (!abort.signal.aborted) {
          setError(e.message);
        }
      });
    return () => abort.abort();
  }, []);
  const { profile, error: profileError } = useHistoricalProfile(id);
  const sessions = teams
    .filter((t) => t.name === name)
    .sort(
      (a, b) =>
        (b.session_year || 0) - (a.session_year || 0) || Number(b.session_external_id) - Number(a.session_external_id),
    );
  const { scored, totals, rows } = historicalResults(profile, filter);
  return (
    <section className="apa-card">
      <h2>Previous sessions</h2>
      <HistoricalSessionFilters
        name={name}
        setName={setName}
        setId={setId}
        teams={teams}
        id={id}
        sessions={sessions}
        analytics={analytics}
        filter={filter}
        setFilter={setFilter}
      />
      {(error || profileError) && <p role="alert">{error || profileError}</p>}
      {id && !profile && !profileError && <p role="status">Loading session…</p>}
      {profile && (
        <>
          <p className="apa-muted">
            {profile.session_name} · {profile.schedule_imported ? "Imported schedule" : "Partial schedule"}
          </p>
          <div className="apa-dashboard-metrics">
            {[
              ["Points", totals.played ? totals.points : "—"],
              ["W–L–T", totals.played ? totals.wins + "–" + totals.losses + "–" + totals.ties : "—"],
              ["Points / match", totals.average?.toFixed(1) ?? "—"],
              ["Scored matches", totals.played],
            ].map(([label, value]) => (
              <div key={label}>
                <span>{label}</span>
                <strong>{value}</strong>
              </div>
            ))}
          </div>
          {analytics ? (
            <HistoricalTeamResults profile={profile} />
          ) : (
            <HistoricalMatchTable rows={rows} id={id} scored={scored} />
          )}
          <p className="apa-muted">Recorded results only; incomplete imports are not counted as losses.</p>
        </>
      )}
    </section>
  );
}

function HistoricalSessionFilters({
  name,
  setName,
  setId,
  teams,
  id,
  sessions,
  analytics,
  filter,
  setFilter,
}: {
  name: string;
  setName: import("react").Dispatch<import("react").SetStateAction<string>>;
  setId: import("react").Dispatch<import("react").SetStateAction<string>>;
  teams: HistoryDirectoryTeam[];
  id: string;
  sessions: HistoryDirectoryTeam[];
  analytics: boolean;
  filter: string;
  setFilter: import("react").Dispatch<import("react").SetStateAction<string>>;
}) {
  return (
    <div className="apa-evidence-filters">
      <label>
        Team
        <select
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setId("");
          }}
        >
          <option value="">Choose team</option>
          {[...new Set(teams.map((t) => t.name))].sort().map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      <label>
        Session
        <select value={id} onChange={(e) => setId(e.target.value)}>
          <option value="">Choose session</option>
          {sessions.map((t) => (
            <option key={t.external_id} value={t.external_id}>
              {t.session_name} · #{t.external_id}
            </option>
          ))}
        </select>
      </label>
      {!analytics && (
        <label>
          Matches
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="all">All</option>
            <option value="completed">Scored</option>
            <option value="upcoming">Upcoming</option>
          </select>
        </label>
      )}
    </div>
  );
}

function HistoricalTeamResults({ profile }: { profile: HistoricalTeamProfile }) {
  return (
    <div className="apa-stat-table-wrap">
      <table className="apa-stat-table">
        <thead>
          <tr>
            {["Player", "Played", "Wins", "Points", "PPM"].map((l) => (
              <th key={l}>{l}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[...profile.players]
            .sort((a, b) => b.points - a.points)
            .map((p) => (
              <tr key={p.alias_external_id}>
                <th scope="row">
                  <Link to={"/players/" + encodeURIComponent(p.alias_external_id)}>{p.name}</Link>
                </th>
                <td>{p.played}</td>
                <td>{p.played ? p.wins : "—"}</td>
                <td>{p.played ? p.points : "—"}</td>
                <td>{p.played ? (p.points / p.played).toFixed(2) : "—"}</td>
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}

function HistoricalMatchTable({
  rows,
  id,
  scored,
}: {
  rows: HistoricalMatch[];
  id: string;
  scored: (r: HistoricalMatch) => r is HistoricalMatch & { points: number; opponent_points: number };
}) {
  return (
    <div className="apa-stat-table-wrap">
      <table className="apa-stat-table">
        <thead>
          <tr>
            {["Week", "Date", "Opponent", "Score"].map((l) => (
              <th key={l}>{l}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.external_id}>
              <td>{r.week ?? "—"}</td>
              <td>{r.starts_at ? new Date(r.starts_at).toLocaleDateString() : "—"}</td>
              <th scope="row">
                <Link to={"/matches/" + encodeURIComponent(id) + "/" + encodeURIComponent(r.external_id)}>
                  {r.opponent_name}
                </Link>
              </th>
              <td>{scored(r) ? r.points + "–" + r.opponent_points : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <p>No matching fixtures.</p>}
    </div>
  );
}

function historicalResults(profile: ReturnType<typeof useHistoricalProfile>["profile"], filter: string) {
  const scored = (r: HistoricalMatch): r is HistoricalMatch & { points: number; opponent_points: number } =>
    isInteger(r.points) && isInteger(r.opponent_points);
  const results = (profile?.matches || []).filter(scored).map((r) => ({
    ...r,
    against: r.opponent_points,
    outcome: matchOutcome(r.points, r.opponent_points),
  }));
  const totals = summarizeResults(results);
  const rows = (profile?.matches || []).filter(
    (r) =>
      filter === "all" || (filter === "completed" ? scored(r) : !scored(r) && timestamp(r.starts_at) >= Date.now()),
  );
  return { scored, totals, rows };
}
