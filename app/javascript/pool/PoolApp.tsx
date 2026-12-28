import type { PracticeListResponse } from "../types/practice.ts";
import { readPracticeMatches } from "./practiceApi.ts";

type PoolAppProps = { logoutPath?: string; logoutToken?: string; admin?: boolean };
import OfficialComparison from "./OfficialComparison.tsx";
import { SELF, practiceStatistics, participants, opponentKey } from "../apa/practiceStatistics";
import PracticeScreen, { RollingTrends, ConsistencyDetails, BreakDetails } from "../apa/PracticeScreen";
import { useUrlSelection } from "./useUrlSelection";
import { useEffect, useState } from "react";
import { NavLink, Route, Routes, useSearchParams, useNavigate } from "react-router-dom";

const navIcons = {
  "/": "M3 10 12 3l9 7v11h-6v-7H9v7H3z",
  "/play": "M8 5l12 7-12 7z",
  "/history": "M3 12a9 9 0 1 0 3-7M3 3v6h6M12 7v5l4 2",
  "/analytics": "M4 20h16M7 16V9M12 16V4M17 16v-5",
  "/players":
    "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-4M16 3a4 4 0 0 1 0 8",
  "/settings": "M4 6h16M4 12h16M4 18h16M8 3v6M16 9v6M11 15v6",
};

const sections: { path: keyof typeof navIcons; label: string }[] = [
  { path: "/", label: "Overview" },
  { path: "/play", label: "Play" },
  { path: "/history", label: "History" },
  { path: "/analytics", label: "Analytics" },
  { path: "/players", label: "Players" },
  { path: "/settings", label: "Settings" },
];

function Overview() {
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
      )}
    </>
  );
}

function Players() {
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

function Play() {
  const [params, setParams] = useSearchParams();
  return (
    <PracticeScreen
      section="play"
      resumeMatchId={params.get("match")}
      onOpenMatch={(id) =>
        setParams((previous) => {
          const next = new URLSearchParams(previous);
          next.set("match", String(id));
          return next;
        })
      }
      onCloseMatch={() =>
        setParams((previous) => {
          const next = new URLSearchParams(previous);
          next.delete("match");
          return next;
        })
      }
    />
  );
}

function History() {
  const [params, setParams] = useSearchParams();
  const filters = Object.fromEntries(
    ["from", "to", "game", "player", "opponent", "classification", "format"].map((key) => [key, params.get(key) || ""]),
  );
  return (
    <PracticeScreen
      section="history"
      initialFilters={filters}
      resumeMatchId={params.get("match")}
      onOpenMatch={(id) =>
        setParams((previous) => {
          const next = new URLSearchParams(previous);
          next.set("match", String(id));
          return next;
        })
      }
      onCloseMatch={() =>
        setParams((previous) => {
          const next = new URLSearchParams(previous);
          next.delete("match");
          return next;
        })
      }
    />
  );
}

function Analytics() {
  const navigate = useNavigate();
  return (
    <>
      <PracticeScreen
        section="analytics"
        onOpenMatch={(id) => navigate("/history?match=" + id)}
        onViewHistory={(filters) => navigate("/history?" + new URLSearchParams(filters).toString())}
      />
      <OfficialComparison />
    </>
  );
}

function PendingScreen({ title }: { title: string }) {
  return (
    <>
      <h1>{title}</h1>
      <section className="apa-card">
        <p>This section is not connected yet.</p>
      </section>
    </>
  );
}

export default function PoolApp({ logoutPath, logoutToken, admin }: PoolAppProps) {
  const [theme, setTheme] = useState(() => {
    try {
      const saved = localStorage.getItem("pool-color-theme");
      if (saved === "light" || saved === "dark") {
        return saved;
      }
    } catch {}
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  });
  useEffect(() => {
    document.documentElement.dataset.apaTheme = theme;
    try {
      localStorage.setItem("pool-color-theme", theme);
    } catch {}
  }, [theme]);
  return (
    <div className="apa-shell">
      <header className="apa-header">
        <NavLink to="/" className="apa-brand">
          <span className="apa-ball" aria-hidden="true">
            8
          </span>
          <span>Pool Tracker</span>
        </NavLink>
        <div className="apa-header-actions">
          <button
            type="button"
            className="apa-theme-toggle"
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          >
            {theme === "dark" ? "☀" : "☾"}
          </button>
          <form action={logoutPath} method="post">
            <input type="hidden" name="_method" value="delete" />
            <input type="hidden" name="authenticity_token" value={logoutToken} />
            <button type="submit" className="apa-button">
              Sign out
            </button>
          </form>
        </div>
      </header>
      <nav className="apa-nav" aria-label="Pool Tracker navigation">
        {sections.map(({ path, label }) => (
          <NavLink key={path} to={path} end={path === "/"} data-tab={path.slice(1) || "home"}>
            <svg
              aria-hidden="true"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d={navIcons[path]} />
            </svg>
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
      <main className="apa-main">
        <Routes>
          <Route path="/" element={<Overview />} />
          <Route path="/play" element={<Play />} />
          <Route path="/history" element={<History />} />
          <Route path="/analytics" element={<Analytics />} />
          <Route path="/players" element={<Players />} />
          <Route
            path="/settings"
            element={
              <>
                <PracticeScreen key="settings" section="settings" />
                {admin && (
                  <section className="apa-card">
                    <h2>Account invitations</h2>
                    <a href="/admin/practice-invitations">Manage practice invitations</a>
                  </section>
                )}
              </>
            }
          />
          <Route path="*" element={<PendingScreen title="Page not found" />} />
        </Routes>
      </main>
    </div>
  );
}

function PerformanceOverview({
  classification,
  setClassification,
  data,
  stats,
  percent,
  streak,
}: {
  classification: string;
  setClassification: (value: string, related?: Record<string, string>) => void;
  data: PracticeListResponse;
  stats: ReturnType<typeof practiceStatistics>;
  percent: (value: number | null | undefined) => string;
  streak: number;
}) {
  return (
    <section className="apa-card">
      <h2>Performance overview</h2>
      <label>
        Classification{" "}
        <select value={classification} onChange={(event) => setClassification(event.target.value)}>
          <option value="">All matches</option>
          <option value="practice">Practice</option>
          <option value="competitive">Competitive</option>
        </select>
      </label>
      <p className="apa-muted">All-time results for {data.practice_display_name || SELF}.</p>
      <div className="apa-metrics apa-practice-metrics">
        {[
          ["Completed matches", stats.matches],
          ["Match win rate", percent(stats.matchWinRate)],
          ["Racks played", stats.games],
          ["Rack win rate", percent(stats.gameWinRate)],
          ["Current rack streak", streak ? Math.abs(streak) + (streak > 0 ? " W" : " L") : "—"],
        ].map(([label, value]) => (
          <div className="apa-card" key={label}>
            <strong>{value}</strong>
            <span>{label}</span>
          </div>
        ))}
      </div>
      <NavLink className="apa-link" to="/analytics">
        View analytics
      </NavLink>
    </section>
  );
}

function PlayerHeadToHead({
  discipline,
  setDiscipline,
  opponents,
  display,
  percent,
  matchup,
  setRival,
  selected,
  number,
  classification,
}: {
  discipline: string;
  setDiscipline: (value: string, related?: Record<string, string>) => void;
  opponents: OpponentPerformance[];
  display: (name: string) => string;
  percent: (value: number | null | undefined) => string;
  matchup: OpponentPerformance | undefined;
  setRival: (value: string, related?: Record<string, string>) => void;
  selected: string;
  number: (value: number | null | undefined) => string;
  classification: string;
}) {
  return (
    <section className="apa-card">
      <h2>Head-to-head</h2>
      <label>
        Game type{" "}
        <select
          value={discipline}
          onChange={(event) => {
            setDiscipline(event.target.value, { opponent: "" });
          }}
        >
          <option value="">All games</option>
          <option value="eight_ball">8-ball</option>
          <option value="nine_ball">9-ball</option>
        </select>
      </label>
      {!opponents.length && <p>No completed racks against tracked opponents.</p>}
      {opponents.map(({ name, result }) => (
        <div className="apa-practice-history" key={name}>
          <span>
            {display(name)}
            <small>
              {result.wins}–{result.losses} racks · {percent(result.gameWinRate)}
            </small>
          </span>
          <button
            type="button"
            className="apa-secondary"
            aria-pressed={matchup?.name === name}
            onClick={() => setRival(matchup?.name === name ? "" : name)}
          >
            Details
          </button>
        </div>
      ))}
      {matchup && (
        <div className="apa-card">
          <h2>
            {display(selected)} vs {display(matchup.name)}
          </h2>
          <div className="apa-metrics apa-practice-metrics">
            {[
              ["Match W–L–T", [matchup.result.matchWins, matchup.result.matchLosses, matchup.result.ties].join("–")],
              ["Match win rate", percent(matchup.result.matchWinRate)],
              ["Average innings", number(matchup.result.averageInnings)],
              ["Innings per win", number(matchup.result.inningsPerWin)],
              ["Defenses per rack", number(matchup.result.playerDefenseRate)],
              ["Scratches per tracked rack", number(matchup.result.playerScratchRate)],
              ["Breaking win rate", percent(matchup.result.breakResults[0].winRate)],
              ["Receiving win rate", percent(matchup.result.breakResults[1].winRate)],
              ["9-ball points per inning", number(matchup.result.nineBallEfficiency.pointsPerInning)],
            ].map(([label, value]) => (
              <div className="apa-card" key={label}>
                <strong>{value}</strong>
                <span>{label}</span>
              </div>
            ))}
          </div>
          <h2>Recent rack form</h2>
          <p className="apa-muted">Latest {Math.min(10, matchup.result.games)} racks against this opponent</p>
          <div className="pool-recent-form" aria-label="Recent rack results, oldest to newest">
            {matchup.result.consistency.recentResults.slice(-10).map((result, index) => (
              <span
                key={index}
                className={result === "W" ? "pool-form-win" : "pool-form-loss"}
                aria-label={result === "W" ? "Win" : "Loss"}
              >
                {result}
              </span>
            ))}
          </div>
          <ConsistencyDetails consistency={matchup.result.consistency} />
          <BreakDetails stats={matchup.result} />
          <RollingTrends
            key={JSON.stringify([selected, matchup.name, discipline, classification])}
            rolling={matchup.result.rolling}
            rollingMatches={matchup.result.rollingMatches}
          />
          <NavLink
            to={
              "/history?" +
              new URLSearchParams({
                player: selected,
                opponent: matchup.name,
                game: discipline,
                classification,
              }).toString()
            }
          >
            View head-to-head history
          </NavLink>
        </div>
      )}
    </section>
  );
}

type OpponentPerformance = { name: string; result: ReturnType<typeof practiceStatistics> };
