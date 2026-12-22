import { SELF, practiceStatistics } from "../apa/practiceStatistics";
import PracticeScreen from "../apa/PracticeScreen";
import { useEffect, useState } from "react";
import { NavLink, Route, Routes } from "react-router-dom";

const sections = [
  { path: "/", label: "Overview" },
  { path: "/play", label: "Play" },
  { path: "/history", label: "History" },
  { path: "/analytics", label: "Analytics" },
  { path: "/players", label: "Players" },
  { path: "/settings", label: "Settings" }
];

function Overview() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/practice-matches", { headers: { Accept: "application/json" }, signal: controller.signal })
      .then(response => { if (!response.ok) throw new Error("Unable to load matches."); return response.json(); })
      .then(setData).catch(err => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [reload]);
  const percent = value => value == null ? "—" : value.toFixed(1) + "%";
  const matches = data?.matches || [];
  const active = matches.filter(match => !match.finished);
  const stats = practiceStatistics(matches, SELF, "");
  const streak = stats.consistency.currentStreak;
  return <>
    <h1>Pool Tracker</h1>
    <p className="apa-muted">Your manually tracked pool performance.</p>
    {error && <section className="apa-card" role="alert">{error} <button onClick={() => { setError(""); setReload(n => n + 1); }}>Retry</button></section>}
    {!data && !error && <p role="status">Loading matches…</p>}
    {data && <>
      <section className="apa-card">
        <h2>Ready to play?</h2>
        <NavLink className="apa-link" to="/play">Start or resume a match</NavLink>
        <p>{active.length} unfinished {active.length === 1 ? "match" : "matches"}</p>
        {active.slice(0, 5).map(match => <p key={match.id}>{match.player_name === SELF ? data.practice_display_name || SELF : match.player_name} vs {match.opponent_name === SELF ? data.practice_display_name || SELF : match.opponent_name} · {match.played_on}</p>)}
      </section>
      <section className="apa-card">
        <h2>Performance overview</h2>
        <p className="apa-muted">All-time results for {data.practice_display_name || SELF}.</p>
        <div className="apa-metrics apa-practice-metrics">{[
          ["Completed matches", stats.matches], ["Match win rate", percent(stats.matchWinRate)],
          ["Racks played", stats.games], ["Rack win rate", percent(stats.gameWinRate)],
          ["Current rack streak", streak ? Math.abs(streak) + (streak > 0 ? " W" : " L") : "—"]
        ].map(([label, value]) => <div className="apa-card" key={label}><strong>{value}</strong><span>{label}</span></div>)}</div>
        <NavLink className="apa-link" to="/analytics">View analytics</NavLink>
      </section>
      {["eight_ball", "nine_ball"].map(game => {
        const result = practiceStatistics(matches.filter(match => match.game_type === game), SELF, "");
        return <section className="apa-card" key={game}><h2>{game === "eight_ball" ? "8-ball" : "9-ball"}</h2><p>{result.games} racks · {result.wins}–{result.losses} W–L · {percent(result.gameWinRate)} win rate</p></section>;
      })}
      <section className="apa-card"><h2>Recent completed sessions</h2>
        {!matches.some(match => match.finished) && <p>No completed sessions yet.</p>}
        {matches.filter(match => match.finished).slice(0, 5).map(match => <p key={match.id}>{match.played_on} · {match.player_name} vs {match.opponent_name} · {match.race_unit === "points" ? match.points.player + "–" + match.points.opponent + " pts" : match.scores.player + "–" + match.scores.opponent}</p>)}
        <NavLink className="apa-link" to="/history">View history</NavLink>
      </section>
    </>}
  </>;
}

function PendingScreen({ title }) {
  return <><h1>{title}</h1><section className="apa-card"><p>This section is not connected yet.</p></section></>;
}

// Unmounted scaffold. Authentication and host routing must be implemented
// before this component is exposed to users or connected to private data.
export default function PoolApp() {
  const [theme, setTheme] = useState(() => {
    try {
      const saved = localStorage.getItem("pool-color-theme");
      if (saved === "light" || saved === "dark") return saved;
    } catch {}
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  });
  useEffect(() => {
    document.documentElement.dataset.apaTheme = theme;
    try { localStorage.setItem("pool-color-theme", theme); } catch {}
  }, [theme]);
  return <div className="apa-shell">
    <header className="apa-header">
      <NavLink to="/" className="apa-brand"><span className="apa-ball" aria-hidden="true">8</span><span>Pool Tracker</span></NavLink>
      <button type="button" className="apa-theme-toggle" aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"} onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>{theme === "dark" ? "☀" : "☾"}</button>
    </header>
    <nav className="apa-nav" aria-label="Pool Tracker navigation">
      {sections.map(({ path, label }) => <NavLink key={path} to={path} end={path === "/"}>{label}</NavLink>)}
    </nav>
    <main className="apa-main">
      <Routes>
        <Route path="/" element={<Overview />} />
        <Route path="/play" element={<PracticeScreen key="play" section="play" />} />
        <Route path="/history" element={<PracticeScreen key="history" section="history" />} />
        <Route path="/analytics" element={<PracticeScreen key="analytics" section="analytics" />} />
        {sections.filter(({ path }) => !["/", "/play", "/history", "/analytics"].includes(path)).map(({ path, label }) => <Route key={path} path={path} element={<PendingScreen title={label} />} />)}
        <Route path="*" element={<PendingScreen title="Page not found" />} />
      </Routes>
    </main>
  </div>;
}
