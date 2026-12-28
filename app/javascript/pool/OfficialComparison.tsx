import type { OfficialComparisonResponse, PracticeListResponse } from "../types/practice.ts";
import { readOfficialComparison, readPracticeMatches } from "./practiceApi.ts";
import { useUrlSelection } from "./useUrlSelection";
import { useEffect, useState } from "react";
import { comparisonMatches, comparisonStats, comparisonPercent } from "./officialComparison";
import { SELF, participants, opponentKey } from "../apa/practiceStatistics";

export default function OfficialComparison() {
  const [data, setData] = useState<[OfficialComparisonResponse, PracticeListResponse] | null>(null);
  const [error, setError] = useState("");
  const [official, setOfficial] = useUrlSelection("official");
  const [player, setPlayer] = useUrlSelection("comparisonPlayer", SELF);
  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      readOfficialComparison(controller.signal),
      readPracticeMatches(controller.signal, "Unable to load comparison."),
    ])
      .then(setData)
      .catch((err) => {
        if (!controller.signal.aborted) {
          setError(err.message);
        }
      });
    return () => controller.abort();
  }, []);
  if (error) {
    return (
      <section className="apa-card">
        <h2>Official APA vs. practice</h2>
        <p role="alert">{error}</p>
      </section>
    );
  }
  if (!data) {
    return (
      <section className="apa-card">
        <h2>Official APA vs. practice</h2>
        <p role="status">Loading comparison…</p>
      </section>
    );
  }
  const [league, practice] = data;
  const rows = league.teams.flatMap((team, i) => team.players.map((entry, j) => ({ team, entry, key: i + ":" + j })));
  const chosen = rows.find((row) => row.key === official);
  const matches = comparisonMatches(practice.matches);
  const names = [
    ...new Map([SELF, ...matches.flatMap(participants)].map((name) => [opponentKey(name), name])).values(),
  ];
  const stats = comparisonStats(matches, player);
  const played = chosen?.entry.matches_played;
  const won = chosen?.entry.matches_won;
  const percent = comparisonPercent;
  return (
    <OfficialPracticeMetrics
      rows={rows}
      official={official}
      setOfficial={setOfficial}
      player={player}
      setPlayer={setPlayer}
      names={names}
      practice={practice}
      chosen={chosen}
      played={played}
      stats={stats}
      won={won}
      percent={percent}
    />
  );
}

function OfficialPracticeMetrics({
  rows,
  official,
  setOfficial,
  player,
  setPlayer,
  names,
  practice,
  chosen,
  played,
  stats,
  won,
  percent,
}: {
  rows: OfficialPlayer[];
  official: string;
  setOfficial: (value: string, related?: Record<string, string>) => void;
  player: string;
  setPlayer: (value: string, related?: Record<string, string>) => void;
  names: string[];
  practice: PracticeListResponse;
  chosen: OfficialPlayer | undefined;
  played: number | null | undefined;
  stats: ReturnType<typeof comparisonStats>;
  won: number | null | undefined;
  percent: (wins: number | null | undefined, total: number | null | undefined) => string;
}) {
  return (
    <section className="apa-card">
      <h2>Official APA vs. practice</h2>
      <p className="apa-muted">
        8-ball only. Official team statistics and all-time completed fixed-race practice matches are separate samples,
        not equivalent playing conditions. No automatic player matching.
      </p>
      {!rows.length ? (
        <p>No synchronized official player statistics available for this account.</p>
      ) : (
        <>
          <label>
            Official team / player{" "}
            <select value={official} onChange={(event) => setOfficial(event.target.value)}>
              <option value="">Choose official player</option>
              {rows.map((row) => (
                <option key={row.key} value={row.key}>
                  {row.team.team_name} — {row.entry.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Practice player{" "}
            <select value={player} onChange={(event) => setPlayer(event.target.value)}>
              {names.map((name) => (
                <option key={name} value={name}>
                  {name === SELF ? practice.practice_display_name || SELF : name}
                </option>
              ))}
            </select>
          </label>
          {chosen && (
            <>
              <p className="apa-muted">
                Official statistics synced:{" "}
                {chosen.team.synced_at ? new Date(chosen.team.synced_at).toLocaleString() : "Unknown"}
              </p>
              <PracticeComparisonTable played={played} stats={stats} won={won} percent={percent} />
              <p className="apa-muted">
                Official innings and defensive shots are not available in the synchronized dataset. No values are
                estimated.
              </p>
            </>
          )}
        </>
      )}
    </section>
  );
}

type OfficialTeam = OfficialComparisonResponse["teams"][number];
type OfficialPlayer = { team: OfficialTeam; entry: OfficialTeam["players"][number]; key: string };

function PracticeComparisonTable({
  played,
  stats,
  won,
  percent,
}: {
  played: number | null | undefined;
  stats: ReturnType<typeof comparisonStats>;
  won: number | null | undefined;
  percent: (wins: number | null | undefined, total: number | null | undefined) => string;
}) {
  return (
    <table>
      <thead>
        <tr>
          <th>Metric</th>
          <th>Official APA</th>
          <th>Practice</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <th>Matches played</th>
          <td>{played ?? "—"}</td>
          <td>{stats.matches}</td>
        </tr>
        <tr>
          <th>Matches won</th>
          <td>{won ?? "—"}</td>
          <td>{stats.matchWins}</td>
        </tr>
        <tr>
          <th>Match win rate</th>
          <td>{percent(won, played)}</td>
          <td>{percent(stats.matchWins, stats.matches)}</td>
        </tr>
      </tbody>
    </table>
  );
}
