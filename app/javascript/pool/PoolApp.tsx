import OfficialComparison from "./OfficialComparison.tsx";
import PracticeScreen from "../apa/PracticeScreen";
import { useEffect, useState } from "react";
import { NavLink, Route, Routes, useSearchParams, useNavigate } from "react-router-dom";
import { Overview, Players } from "./PoolDashboard";

type PoolAppProps = { logoutPath?: string; logoutToken?: string; admin?: boolean };

const navIcons = {
  "/": "M3 10 12 3l9 7v11h-6v-7H9v7H3z",
  "/play": "M8 5l12 7-12 7z",
  "/history": "M3 12a9 9 0 1 0 3-7M3 3v6h6M12 7v5l4 2",
  "/analytics": "M4 20h16M7 16V9M12 16V4M17 16v-5",
  "/players":
    "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8" +
    "M22 21v-2a4 4 0 0 0-3-4M16 3a4 4 0 0 1 0 8",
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
