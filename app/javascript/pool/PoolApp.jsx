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
  return <>
    <h1>Pool Tracker</h1>
    <p className="apa-muted">Track your practice and competitive pool matches.</p>
    <section className="apa-card">
      <h2>Ready to play?</h2>
      <p>Start or resume a match from the Play tab.</p>
      <NavLink className="apa-link" to="/play">Go to Play</NavLink>
    </section>
    <section className="apa-card">
      <h2>Performance overview</h2>
      <p className="apa-muted">Your match statistics will appear when the tracker data is connected.</p>
      <NavLink className="apa-link" to="/analytics">View analytics</NavLink>
    </section>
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
