import { NavLink, Route, Routes } from "react-router-dom";
import TeamScreen from "./TeamScreen";
import StatsScreen from "./StatsScreen";
import TeamHistoryScreen from "./TeamHistoryScreen";
import LineupsScreen from "./LineupsScreen";

const sections = [
  { path: "/", label: "Home" },
  { path: "/team", label: "Team" },
  { path: "/matches", label: "Matches" },
  { path: "/lineups", label: "Lineups" },
  { path: "/stats", label: "Stats" },
  { path: "/history", label: "History" }
];

function HomeScreen() {
  return (
    <>
      <h1>Captain's Room</h1>
      <p className="apa-muted">Your 8-ball teams, all in one place.</p>
      <section className="apa-card"><h2>Past sessions</h2><NavLink to="/history" className="apa-link">View team history</NavLink></section>
      <section className="apa-card apa-next">
        <h2>Next match</h2>
        <p>No matches scheduled yet.</p>
        <p className="apa-muted">Set up a draft roster in Team; scheduling is coming later.</p>
      </section>
      <div className="apa-metrics">
        {[["Roster", "—"], ["Session points", "—"], ["Win rate", "—"]].map(([label, value]) => (
          <section className="apa-card" key={label}>
            <span className="apa-muted">{label}</span><strong>{value}</strong>
          </section>
        ))}
      </div>
      <section className="apa-card">
        <h2>Team planning</h2>
        <p>Select available players and plan five-player combinations within the skill limits.</p>
        <NavLink to="/lineups" className="apa-link">Plan lineups</NavLink>
      </section>
    </>
  );
}

function PendingScreen({ title }) {
  return <><h1>{title}</h1><section className="apa-card"><p>This feature is planned for a later phase. No data is available yet.</p></section></>;
}

export default function App({ email, temporaryConnection, temporaryRoster }) {
  const csrf = document.querySelector('meta[name="csrf-token"]')?.content;
  return (
    <div className="apa-shell">
      <header className="apa-header">
        <NavLink to="/" className="apa-brand"><span className="apa-ball" aria-hidden="true">8</span><span>Captain's Room</span></NavLink>
        <form action="/logout" method="post">
          <input type="hidden" name="_method" value="delete" />
          <input type="hidden" name="authenticity_token" value={csrf || ""} />
          <button className="apa-signout" type="submit">Sign out</button>
        </form>
      </header>
      <main className="apa-main">
        <p className="apa-account">Signed in as {email}</p>
        <Routes>
          <Route path="/" element={<HomeScreen />} />
          <Route path="/team" element={<TeamScreen temporaryConnection={temporaryConnection} temporaryRoster={temporaryRoster} />} />
          <Route path="/stats" element={<StatsScreen />} />
          <Route path="/history" element={<TeamHistoryScreen />} />
          <Route path="/lineups" element={<LineupsScreen />} />
          {sections.filter(({ path }) => path === "/matches").map(({ path, label }) => <Route key={path} path={path} element={<PendingScreen title={label} />} />)}
          <Route path="*" element={<PendingScreen title="Page not found" />} />
        </Routes>
      </main>
      <nav className="apa-nav" aria-label="Captain navigation">
        {sections.map(({ path, label }) => <NavLink key={path} to={path} end={path === "/"}>{label}</NavLink>)}
      </nav>
    </div>
  );
}
