import type { PracticeListResponse } from "../types/practice.ts";
import { readPracticeMatches } from "./practiceApi.ts";
import { SELF, practiceStatistics, participants, opponentKey } from "../apa/practiceStatistics";
import { useUrlSelection } from "./useUrlSelection";
import { useEffect, useState } from "react";
import { NavLink } from "react-router-dom";
import { PerformanceOverview, PlayerHeadToHead } from "./PoolPerformance";

export function Overview() {
  const [classification, setClassification] = useUrlSelection("classification");
  const [data, setData] = useState<PracticeListResponse | null>(null);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    readPracticeMatches(controller.signal, "Unable to load matches.")
      .then(setData)
      .catch((err) => {
        if (!controller.signal.aborted) {
          setError(err.message);
        }
      });
    return () => controller.abort();
  }, [reload]);
  const percent = (value: number | null | undefined) => (value == null ? "—" : value.toFixed(1) + "%");
  const matches = (data?.matches || []).filter(
    (match) => !classification || (match.classification || "practice") === classification,
  );
  const active = matches.filter((match) => !match.finished);
  const stats = practiceStatistics(matches, SELF, "");
  const streak = stats.consistency.currentStreak;
  return (
    <>
      <h1>Pool Tracker</h1>
      <p className="apa-muted">Your manually tracked pool performance.</p>
      {error && (
        <section className="apa-card" role="alert">
          {error}{" "}
          <button
            onClick={() => {
              setError("");
              setReload((n) => n + 1);
            }}
          >
            Retry
          </button>
        </section>
      )}
      {!data && !error && <p role="status">Loading matches…</p>}
      {data && (
        <PoolDashboardContent
          active={active}
          data={data}
          classification={classification}
          setClassification={setClassification}
          stats={stats}
          percent={percent}
          streak={streak}
          matches={matches}
        />
      )}
    </>
  );
}

function PoolDashboardContent({
  active,
  data,
  classification,
  setClassification,
  stats,
  percent,
  streak,
  matches,
}: {
  active: import("../types/practice.ts").SavedPracticeMatch[];
  data: PracticeListResponse;
  classification: string;
  setClassification: (value: string, related?: Record<string, string>) => void;
  stats: ReturnType<typeof practiceStatistics>;
  percent: (value: number | null | undefined) => string;
  streak: number;
  matches: import("../types/practice.ts").SavedPracticeMatch[];
}) {
  return (
    <>
      <section className="apa-card">
        <h2>Ready to play?</h2>
        <NavLink className="apa-link" to="/play">
          Start or resume a match
        </NavLink>
        <p>
          {active.length} unfinished {active.length === 1 ? "match" : "matches"}
        </p>
        {active.slice(0, 5).map((match) => (
          <p key={match.id}>
            {match.player_name === SELF ? data.practice_display_name || SELF : match.player_name} vs{" "}
            {match.opponent_name === SELF ? data.practice_display_name || SELF : match.opponent_name} ·{" "}
            {match.played_on} · <NavLink to={"/play?match=" + match.id}>Resume</NavLink>
          </p>
        ))}
      </section>
      <PerformanceOverview
        classification={classification}
        setClassification={setClassification}
        data={data}
        stats={stats}
        percent={percent}
        streak={streak}
      />
      {["eight_ball", "nine_ball"].map((game) => {
        const result = practiceStatistics(
          matches.filter((match) => match.game_type === game),
          SELF,
          "",
        );
        return (
          <section className="apa-card" key={game}>
            <h2>{game === "eight_ball" ? "8-ball" : "9-ball"}</h2>
            <p>
              {result.games} racks · {result.wins}–{result.losses} W–L · {percent(result.gameWinRate)} win rate
            </p>
          </section>
        );
      })}
      <section className="apa-card">
        <h2>Recent completed sessions</h2>
        {!matches.some((match) => match.finished) && <p>No completed sessions yet.</p>}
        {matches
          .filter((match) => match.finished)
          .slice(0, 5)
          .map((match) => (
            <p key={match.id}>
              {match.played_on} · {match.player_name} vs {match.opponent_name} ·{" "}
              {match.race_unit === "points"
                ? match.points.player + "–" + match.points.opponent + " pts"
                : match.scores.player + "–" + match.scores.opponent}{" "}
              · <NavLink to={"/history?match=" + match.id}>View match</NavLink>
            </p>
          ))}
        <NavLink className="apa-link" to="/history">
          View history
        </NavLink>
      </section>
    </>
  );
}

export function Players() {
  const [classification, setClassification] = useUrlSelection("classification");
  const [data, setData] = useState<PracticeListResponse | null>(null);
  const [error, setError] = useState("");
  const [selected, setSelected] = useUrlSelection("player", SELF);
  const [rival, setRival] = useUrlSelection("opponent");
  const [discipline, setDiscipline] = useUrlSelection("game");
  useEffect(() => {
    const controller = new AbortController();
    readPracticeMatches(controller.signal, "Unable to load players.")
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
      <>
        <h1>Players</h1>
        <p role="alert">{error}</p>
      </>
    );
  }
  if (!data) {
    return (
      <>
        <h1>Players</h1>
        <p role="status">Loading players…</p>
      </>
    );
  }
  const matches = data.matches.filter(
    (match) => !classification || (match.classification || "practice") === classification,
  );
  const names = [
    ...new Map([SELF, ...data.matches.flatMap(participants)].map((name) => [opponentKey(name), name])).values(),
  ];
  const display = (name: string) =>
    opponentKey(name) === opponentKey(SELF) ? data.practice_display_name || SELF : name;
  const scoped = discipline ? matches.filter((match) => match.game_type === discipline) : matches;
  const stats = practiceStatistics(matches, selected, "");
  const opponents = names
    .filter((name) => opponentKey(name) !== opponentKey(selected))
    .map((name) => ({ name, result: practiceStatistics(scoped, selected, name) }))
    .filter((row) => row.result.games)
    .sort((a, b) => b.result.games - a.result.games);
  const matchup = opponents.find((row) => opponentKey(row.name) === opponentKey(rival));
  const number = (value: number | null | undefined) => (value == null ? "—" : value.toFixed(1));
  const percent = (value: number | null | undefined) => (value == null ? "—" : value.toFixed(1) + "%");
  const history = matches.filter((match) =>
    participants(match).some((name) => opponentKey(name) === opponentKey(selected)),
  );
  return (
    <PlayerDashboardContent
      classification={classification}
      setClassification={setClassification}
      selected={selected}
      setSelected={setSelected}
      names={names}
      display={display}
      stats={stats}
      percent={percent}
      matches={matches}
      discipline={discipline}
      setDiscipline={setDiscipline}
      opponents={opponents}
      matchup={matchup}
      setRival={setRival}
      number={number}
      history={history}
    />
  );
}

type PlayerDashboardContentProps = {
  classification: string;
  setClassification: (value: string, related?: Record<string, string>) => void;
  selected: string;
  setSelected: (value: string, related?: Record<string, string>) => void;
  names: string[];
  display: (name: string) => string;
  stats: ReturnType<typeof practiceStatistics>;
  percent: (value: number | null | undefined) => string;
  matches: import("../types/practice.ts").SavedPracticeMatch[];
  discipline: string;
  setDiscipline: (value: string, related?: Record<string, string>) => void;
  opponents: { name: string; result: ReturnType<typeof practiceStatistics> }[];
  matchup: { name: string; result: ReturnType<typeof practiceStatistics> } | undefined;
  setRival: (value: string, related?: Record<string, string>) => void;
  number: (value: number | null | undefined) => string;
  history: import("../types/practice.ts").SavedPracticeMatch[];
};

function PlayerDashboardContent({
  classification,
  setClassification,
  selected,
  setSelected,
  names,
  display,
  stats,
  percent,
  matches,
  discipline,
  setDiscipline,
  opponents,
  matchup,
  setRival,
  number,
  history,
}: PlayerDashboardContentProps) {
  return (
    <>
      <h1>Players</h1>
      <section className="apa-card">
        <label>
          Classification{" "}
          <select value={classification} onChange={(event) => setClassification(event.target.value)}>
            <option value="">All matches</option>
            <option value="practice">Practice</option>
            <option value="competitive">Competitive</option>
          </select>
        </label>
      </section>
      <section className="apa-card">
        <label>
          Player{" "}
          <select
            value={selected}
            onChange={(event) => {
              setSelected(event.target.value, { opponent: "" });
            }}
          >
            {names.map((name) => (
              <option key={name} value={name}>
                {display(name)}
              </option>
            ))}
          </select>
        </label>
      </section>
      <section className="apa-card">
        <h2>{display(selected)}</h2>
        <div className="apa-metrics apa-practice-metrics">
          {[
            ["Match record", [stats.matchWins, stats.matchLosses, stats.ties].join("–")],
            ["Match win rate", percent(stats.matchWinRate)],
            ["Rack record", stats.wins + "–" + stats.losses],
            ["Rack win rate", percent(stats.gameWinRate)],
            ["Average innings", stats.averageInnings == null ? "—" : stats.averageInnings.toFixed(1)],
          ].map(([label, value]) => (
            <div className="apa-card" key={label}>
              <strong>{value}</strong>
              <span>{label}</span>
            </div>
          ))}
        </div>
      </section>
      {["eight_ball", "nine_ball"].map((game) => {
        const result = practiceStatistics(
          matches.filter((match) => match.game_type === game),
          selected,
          "",
        );
        return (
          <section className="apa-card" key={game}>
            <h2>{game === "eight_ball" ? "8-ball" : "9-ball"}</h2>
            <p>
              {result.games} racks · {result.wins}–{result.losses} W–L · {percent(result.gameWinRate)}
            </p>
          </section>
        );
      })}
      <PlayerHeadToHead
        discipline={discipline}
        setDiscipline={setDiscipline}
        opponents={opponents}
        display={display}
        percent={percent}
        matchup={matchup}
        setRival={setRival}
        selected={selected}
        number={number}
        classification={classification}
      />
      <PlayerRecentSessions {...{ history, display, selected, classification }} />
    </>
  );
}

function PlayerRecentSessions({
  history,
  display,
  selected,
  classification,
}: Pick<PlayerDashboardContentProps, "history" | "display" | "selected" | "classification">) {
  return (
    <>
      <section className="apa-card">
        <h2>Recent sessions</h2>
        {!history.length && <p>No sessions yet.</p>}
        {history.slice(0, 10).map((match) => (
          <p key={match.id}>
            {match.played_on} · {participants(match).map(display).join(" / ")} ·{" "}
            {match.finished ? "Completed" : "In progress"} ·{" "}
            <NavLink to={"/history?" + new URLSearchParams({ player: selected, match: String(match.id) }).toString()}>
              View match
            </NavLink>
          </p>
        ))}
        <NavLink to={"/history?" + new URLSearchParams({ player: selected, classification }).toString()}>
          View player history
        </NavLink>
      </section>
    </>
  );
}
