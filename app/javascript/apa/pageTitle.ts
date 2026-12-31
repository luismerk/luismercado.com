const pageNames: Record<string, string | undefined> = {
  "/": "Captain's Room",
  "/team": "Teams",
  "/players": "Players",
  "/matches": "Matches",
  "/session-outlook": "Session Outlook",
  "/lineups": "Lineup Planner",
  "/data-management": "Data Management",
  "/diagnostics": "Diagnostics",
  "/prediction-analytics": "Prediction Analytics",
  "/stats": "Team Statistics",
  "/history": "Team History",
  "/practice": "Practice Tracker",
  "/admin/practice-invitations": "Invite Practice Players",
  "/login": "Sign In",
  "/forgot-password": "Forgot Password",
  "/reset-password": "Reset Password",
  "/activate": "Activate Your Account",
};

export function apaPageTitle(pathname: string): string {
  // Match the router's case-insensitive paths and optional trailing slash.
  const path = pathname.toLowerCase().replace(/\/+$/, "") || "/";
  return `${pageNames[path] || (/^\/matches\/[^/]+\/[^/]+$/.test(path) ? "Match Details" : null) || (/^\/history\/teams\/[^/]+$/.test(path) ? "Team Profile" : null) || (/^\/players\/[^/]+$/.test(path) ? "Player Profile" : "Page Not Found")} | APA Captain`;
}
