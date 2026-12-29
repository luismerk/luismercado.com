import type { ReactNode } from "react";
import HistoryTeamProfileScreen from "./HistoryTeamProfileScreen";
import PlayerDirectoryScreen from "./PlayerDirectoryScreen";
import PlayerProfileScreen from "./PlayerProfileScreen";
import { useEffect, useRef, useState } from "react";
import { Navigate, NavLink, Route, Routes, useLocation } from "react-router-dom";
import TeamScreen from "./TeamScreen";
import DataManagementScreen from "./DataManagementScreen";
import { apaPageTitle } from "./pageTitle";
import StatsScreen from "./StatsScreen";
import TeamHistoryScreen from "./TeamHistoryScreen";
import HomeDashboard from "./HomeDashboard.tsx";
import LineupsScreen from "./LineupsScreen";
import SessionOutlookScreen from "./SessionOutlookScreen";
import PredictionAnalyticsScreen from "./PredictionAnalyticsScreen";
import ScheduleScreen from "./ScheduleScreen";
import MatchDetailScreen from "./MatchDetailScreen";

const navIcons: Record<string, string> = {
  "/": "M3 10 12 3l9 7v11h-6v-7H9v7H3z",
  "/players": "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M18 8v6M15 11h6",
  "/team":
    "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8" +
    "M22 21v-2a4 4 0 0 0-3-4M16 3a4 4 0 0 1 0 8",
  "/matches": "M3 5h18v16H3zM7 3v4M17 3v4M3 10h18",
  "/session-outlook": "M3 20h18M4 15l5-5 4 3 7-9M15 4h5v5",
  "/lineups": "M4 6h16M4 12h16M4 18h16M8 3v6M16 9v6M11 15v6",
  "/stats": "M4 20h16M7 16V9M12 16V4M17 16v-5",
  "/history": "M3 12a9 9 0 1 0 3-7M3 3v6h6M12 7v5l4 2",
  "/data-management": "M4 6c0-4 16-4 16 0v12c0 4-16 4-16 0zM4 6c0 4 16 4 16 0M4 12c0 4 16 4 16 0",
  "/diagnostics": "M3 12h4l3-7 4 14 3-7h4",
  "/prediction-analytics": "M3 20h18M4 15l5-5 4 3 7-9M15 4h5v5",
  "/invite": "M3 21v-2a5 5 0 0 1 10 0v2M8 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M19 8v8M15 12h8",
  "/practice": "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6",
};

const sections = [
  { path: "/", label: "Home" },
  { path: "/team", label: "Team" },
  { path: "/players", label: "Players" },
  { path: "/matches", label: "Matches" },
  { path: "/stats", label: "Stats" },
  { path: "/history", label: "History" },
  { path: "/practice", label: "Practice" },
];

function NavIcon({ path }: { path: string }) {
  return (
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
  );
}

function NavigationLink({ path, label }: { path: string; label: string }) {
  return (
    <NavLink to={path} end={path === "/"} data-tab={path.slice(1) || "home"}>
      <NavIcon path={path} />
      <span>{label}</span>
    </NavLink>
  );
}

function ToolMenu({ label, paths, children }: { label: string; paths: string[]; children: ReactNode }) {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    setOpen(false);
  }, [pathname]);
  useEffect(() => {
    if (!open) {
      return;
    }
    const outside = (event: PointerEvent) => {
      if (!(event.target instanceof Node) || !ref.current?.contains(event.target)) {
        setOpen(false);
      }
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  return (
    <div
      className="apa-header-menu"
      ref={ref}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setOpen(false);
        }
      }}
    >
      <button
        ref={trigger}
        type="button"
        className={"apa-header-menu-trigger" + (paths.includes(pathname) ? " active" : "")}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <NavIcon path={paths[0]} />
        <span>{label}</span>
        <span aria-hidden="true" className="apa-menu-chevron">
          ⌄
        </span>
      </button>
      {open && (
        <nav className="apa-header-menu-panel" aria-label={label} onClick={() => setOpen(false)}>
          {children}
        </nav>
      )}
    </div>
  );
}

function PracticeMovedScreen() {
  return (
    <>
      <h1>Practice has moved</h1>
      <section className="apa-card">
        <p>Pool Tracker is now the home for practice scoring, match history and statistics.</p>
        <p>Your existing account and matches are unchanged. Sign in with the same credentials.</p>
        <a className="apa-link" href="https://pool.luismercado.com/">
          Open Pool Tracker
        </a>
      </section>
    </>
  );
}

function PendingScreen({ title }: { title: string }) {
  return (
    <>
      <h1>{title}</h1>
      <section className="apa-card">
        <p>This feature is planned for a later phase. No data is available yet.</p>
      </section>
    </>
  );
}

export default function App({
  email,
  practiceOnly,
  admin,
  captainTools,
}: {
  email?: string;
  practiceOnly?: boolean;
  admin?: boolean;
  captainTools?: boolean;
}) {
  const { pathname } = useLocation();
  useEffect(() => {
    document.title = apaPageTitle(pathname);
  }, [pathname]);
  const csrf = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content;
  return (
    <div className="apa-shell apa-captain-shell" data-section={pathname.split("/")[1] || "home"}>
      <CaptainHeader practiceOnly={practiceOnly} captainTools={captainTools} admin={admin} csrf={csrf} email={email} />
      <nav
        className={"apa-nav apa-member-nav" + (practiceOnly ? " apa-nav-practice-only" : "")}
        aria-label={practiceOnly ? "Practice navigation" : "Team navigation"}
      >
        {sections
          .filter(({ path }) => (practiceOnly ? path === "/practice" : path !== "/practice"))
          .map(({ path, label }) => (
            <NavigationLink key={path} path={path} label={label} />
          ))}
      </nav>
      <CaptainMain practiceOnly={practiceOnly} captainTools={captainTools} admin={admin} email={email} />
    </div>
  );
}

function CaptainHeader({
  practiceOnly,
  captainTools,
  admin,
  csrf,
  email,
}: {
  practiceOnly: boolean | undefined;
  captainTools: boolean | undefined;
  admin: boolean | undefined;
  csrf: string | undefined;
  email: string | undefined;
}) {
  return (
    <header className="apa-header">
      <NavLink to={practiceOnly ? "/practice" : "/"} className="apa-brand">
        <span className="apa-ball" aria-hidden="true">
          8
        </span>
        <span>{practiceOnly ? "Practice Tracker" : "Captain's Room"}</span>
      </NavLink>
      {!practiceOnly && (captainTools || admin) && (
        <div className="apa-header-tools">
          <NavLink to="/lineups" className="apa-header-menu-trigger">
            <NavIcon path="/lineups" />
            <span>Lineup Planner</span>
          </NavLink>
          <NavLink to="/session-outlook" className="apa-header-menu-trigger">
            <NavIcon path="/session-outlook" />
            <span>Session Outlook</span>
          </NavLink>
          {admin && (
            <ToolMenu label="Administration" paths={["/data-management", "/diagnostics", "/prediction-analytics"]}>
              <NavigationLink path="/data-management" label="Data Management" />
              <NavigationLink path="/diagnostics" label="Diagnostics" />
              <NavigationLink path="/prediction-analytics" label="Prediction Analytics" />
              <a href="/admin/practice-invitations">
                <NavIcon path="/invite" />
                <span>Invite players</span>
              </a>
            </ToolMenu>
          )}
        </div>
      )}
      <div className="apa-header-actions">
        <button type="button" className="apa-theme-toggle" data-apa-theme-toggle aria-label="Switch color theme">
          ◐
        </button>
        <form action="/logout" method="post">
          <input type="hidden" name="_method" value="delete" />
          <input type="hidden" name="authenticity_token" value={csrf || ""} />
          <button className="apa-signout" type="submit" title={`Signed in as ${email}`}>
            Sign out
          </button>
        </form>
      </div>
    </header>
  );
}

function CaptainMain({
  practiceOnly,
  captainTools,
  admin,
  email,
}: {
  practiceOnly: boolean | undefined;
  captainTools: boolean | undefined;
  admin: boolean | undefined;
  email: string | undefined;
}) {
  return (
    <main className="apa-main">
      {practiceOnly ? (
        <Routes>
          <Route path="/practice" element={<PracticeMovedScreen />} />
          <Route path="*" element={<Navigate to="/practice" replace />} />
        </Routes>
      ) : (
        <Routes>
          <Route path="/" element={<HomeDashboard captainTools={captainTools || admin} />} />
          <Route path="/team" element={<TeamScreen />} />
          <Route path="/players" element={<PlayerDirectoryScreen />} />
          <Route path="/players/:aliasId" element={<PlayerProfileScreen />} />
          <Route path="/stats" element={<StatsScreen email={email} />} />
          <Route path="/history" element={<TeamHistoryScreen />} />
          <Route path="/history/teams/:teamId" element={<HistoryTeamProfileScreen />} />
          <Route path="/practice" element={<PracticeMovedScreen />} />
          <Route
            path="/session-outlook"
            element={captainTools || admin ? <SessionOutlookScreen /> : <Navigate to="/" replace />}
          />
          <Route path="/lineups" element={captainTools || admin ? <LineupsScreen /> : <Navigate to="/" replace />} />
          <Route
            path="/prediction-analytics"
            element={admin ? <PredictionAnalyticsScreen /> : <Navigate to="/" replace />}
          />
          <Route
            path="/data-management"
            element={admin ? <DataManagementScreen key="management" /> : <Navigate to="/" replace />}
          />
          <Route
            path="/diagnostics"
            element={admin ? <DataManagementScreen key="diagnostics" diagnostics /> : <Navigate to="/" replace />}
          />
          <Route path="/matches" element={<ScheduleScreen />} />
          <Route
            path="/matches/:teamId/:matchId"
            element={<MatchDetailScreen captainTools={captainTools || admin} />}
          />
          <Route path="*" element={<PendingScreen title="Page not found" />} />
        </Routes>
      )}
    </main>
  );
}
