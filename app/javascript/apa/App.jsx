import { useEffect, useState, useSyncExternalStore } from "react";
import { createTemporaryCredential } from "./temporaryCredential";
import { rememberLiveTeam } from "./liveTeamSelection";
import { Navigate, NavLink, Route, Routes, useLocation } from "react-router-dom";
import TeamScreen from "./TeamScreen";
import { apaPageTitle } from "./pageTitle";
import AuthorizationModal from "./AuthorizationModal";
import StatsScreen from "./StatsScreen";
import TeamHistoryScreen from "./TeamHistoryScreen";
import PracticeScreen from "./PracticeScreen";
import DashboardTeamStats from "./DashboardTeamStats";
import LineupsScreen from "./LineupsScreen";

const sections = [
  { path: "/", label: "Home" },
  { path: "/team", label: "Team" },
  { path: "/matches", label: "Matches" },
  { path: "/lineups", label: "Lineups" },
  { path: "/stats", label: "Stats" },
  { path: "/history", label: "History" },
  { path: "/practice", label: "Practice" }
];

function HomeScreen() {
  return (
    <>
      <h1>Captain's Room</h1>
      <p className="apa-muted">Your 8-ball teams, all in one place.</p>
      <div className="apa-dashboard-stats"><DashboardTeamStats /></div>
      <section className="apa-card apa-next">
        <h2>Next match</h2>
        <p>Schedule unavailable.</p>
        <p className="apa-muted">APA schedule synchronization is not connected yet.</p>
      </section>
      <section className="apa-card">
        <h2>Team planning</h2>
        <p>Plan five-player combinations when a team roster is available.</p>
        <NavLink to="/lineups" className="apa-link">Plan lineups</NavLink>
      </section>
    </>
  );
}

function PendingScreen({ title }) {
  return <><h1>{title}</h1><section className="apa-card"><p>This feature is planned for a later phase. No data is available yet.</p></section></>;
}

export default function App({ email, temporaryConnection, temporaryRoster, configuredConnection, practiceOnly, admin, temporaryAuthorizationMode }) {
  const { pathname } = useLocation();
  useEffect(() => { document.title = apaPageTitle(pathname); }, [pathname]);
  const [temporaryCredential] = useState(() => createTemporaryCredential(temporaryAuthorizationMode));
  const temporarySession = useSyncExternalStore(temporaryCredential.subscribe, temporaryCredential.getSnapshot);
  const [dismissedPrompt, setDismissedPrompt] = useState(null);
  const authorizationMissing = temporaryConnection && temporarySession.mode === "replacement_required";
  const prompt = temporaryConnection ? temporaryCredential.replacementPrompt() : null;
  const modalOpen = !practiceOnly && prompt !== null && prompt !== dismissedPrompt;
  const csrf = document.querySelector('meta[name="csrf-token"]')?.content;
  return (
    <div className="apa-shell">
      <header className="apa-header">
        <NavLink to={practiceOnly ? "/practice" : "/"} className="apa-brand"><span className="apa-ball" aria-hidden="true">8</span><span>{practiceOnly ? "Practice Tracker" : "Captain's Room"}</span></NavLink>
        <div className="apa-header-actions">
        <button type="button" className="apa-theme-toggle" data-apa-theme-toggle aria-label="Switch color theme">◐</button>
        <form action="/logout" method="post" onSubmit={() => { temporaryCredential.clear(); rememberLiveTeam(""); }}>
          <input type="hidden" name="_method" value="delete" />
          <input type="hidden" name="authenticity_token" value={csrf || ""} />
          <button className="apa-signout" type="submit">Sign out</button>
        </form>
        </div>
      </header>
      <nav className={"apa-nav" + (admin ? " apa-nav-admin" : practiceOnly ? " apa-nav-practice-only" : "")} aria-label={practiceOnly ? "Practice navigation" : "Captain navigation"}>
        {sections.filter(({ path }) => !practiceOnly || path === "/practice").map(({ path, label }) => <NavLink key={path} to={path} end={path === "/"}>{label}</NavLink>)}
        {admin && <a href="/admin/practice-invitations">Invite players</a>}
      </nav>
      <main className="apa-main">
        <p className="apa-account">Signed in as {email}</p>
        {!practiceOnly && authorizationMissing && <p className="apa-muted" role="status">APA authorization needs replacement. <NavLink to="/team" onClick={() => setDismissedPrompt(null)}>Reconnect</NavLink></p>}
        {practiceOnly ? <Routes>
          <Route path="/practice" element={<PracticeScreen />} />
          <Route path="*" element={<Navigate to="/practice" replace />} />
        </Routes> : <Routes>
          <Route path="/" element={<HomeScreen />} />
          <Route path="/team" element={<TeamScreen temporarySession={temporarySession} temporaryCredential={temporaryCredential} configuredConnection={configuredConnection} temporaryConnection={temporaryConnection} temporaryRoster={temporaryRoster} modalOpen={modalOpen} />} />
          <Route path="/stats" element={<StatsScreen />} />
          <Route path="/history" element={<TeamHistoryScreen />} />
          <Route path="/practice" element={<PracticeScreen />} />
          <Route path="/lineups" element={<LineupsScreen />} />
          {sections.filter(({ path }) => path === "/matches").map(({ path, label }) => <Route key={path} path={path} element={<PendingScreen title={label} />} />)}
          <Route path="*" element={<PendingScreen title="Page not found" />} />
        </Routes>}
      </main>
      {modalOpen && <AuthorizationModal credential={temporaryCredential} configuredConnection={configuredConnection} onDismiss={() => setDismissedPrompt(prompt)} />}
    </div>
  );
}
