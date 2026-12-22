import { useEffect, useState } from "react";
import { SELF, participants, opponentKey, practiceStatistics } from "../apa/practiceStatistics";

export default function OfficialComparison() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [official, setOfficial] = useState("");
  const [player, setPlayer] = useState(SELF);
  useEffect(() => {
    const controller = new AbortController();
    Promise.all(["/api/official-comparison", "/api/practice-matches"].map(url =>
      fetch(url, { headers: { Accept: "application/json" }, signal: controller.signal })
        .then(response => { if (!response.ok) throw new Error("Unable to load comparison."); return response.json(); })
    )).then(setData).catch(err => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, []);
  if (error) return <section className="apa-card"><h2>Official APA vs. practice</h2><p role="alert">{error}</p></section>;
  if (!data) return <section className="apa-card"><h2>Official APA vs. practice</h2><p role="status">Loading comparison…</p></section>;
  const [league, practice] = data;
  const rows = league.teams.flatMap((team, i) => team.players.map((entry, j) => ({ team, entry, key: i + ":" + j })));
  const chosen = rows.find(row => row.key === official);
  const matches = practice.matches.filter(match => match.game_type === "eight_ball" && match.player_race_to != null && match.opponent_race_to != null && (match.classification || "practice") === "practice");
  const names = [...new Map([SELF, ...matches.flatMap(participants)].map(name => [opponentKey(name), name])).values()];
  const stats = practiceStatistics(matches, player);
  const played = chosen?.entry.matches_played;
  const won = chosen?.entry.matches_won;
  const percent = (wins, total) => Number.isInteger(wins) && total > 0 ? (100 * wins / total).toFixed(1) + "%" : "—";
  return <section className="apa-card">
    <h2>Official APA vs. practice</h2>
    <p className="apa-muted">8-ball only. Official team statistics and all-time completed fixed-race practice matches are separate samples, not equivalent playing conditions. No automatic player matching.</p>
    {!rows.length ? <p>No synchronized official player statistics available for this account.</p> : <>
      <label>Official team / player <select value={official} onChange={event => setOfficial(event.target.value)}><option value="">Choose official player</option>{rows.map(row => <option key={row.key} value={row.key}>{row.team.team_name} — {row.entry.name}</option>)}</select></label>
      <label>Practice player <select value={player} onChange={event => setPlayer(event.target.value)}>{names.map(name => <option key={name} value={name}>{name === SELF ? practice.practice_display_name || SELF : name}</option>)}</select></label>
      {chosen && <>
        <p className="apa-muted">Official statistics synced: {chosen.team.synced_at ? new Date(chosen.team.synced_at).toLocaleString() : "Unknown"}</p>
        <table><thead><tr><th>Metric</th><th>Official APA</th><th>Practice</th></tr></thead><tbody>
          <tr><th>Matches played</th><td>{played ?? "—"}</td><td>{stats.matches}</td></tr>
          <tr><th>Matches won</th><td>{won ?? "—"}</td><td>{stats.matchWins}</td></tr>
          <tr><th>Match win rate</th><td>{percent(won, played)}</td><td>{percent(stats.matchWins, stats.matches)}</td></tr>
        </tbody></table>
        <p className="apa-muted">Official innings and defensive shots are not available in the synchronized dataset. No values are estimated.</p>
      </>}
    </>}
  </section>;
}
