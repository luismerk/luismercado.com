import type { DivisionEvidence } from "../types/apa.ts";

export function divisionStandings(evidence: DivisionEvidence) {
  const rows = evidence.teams.map((team) => ({ ...team, points: 0, played: 0 }));
  const byId = new Map(rows.map((row) => [row.external_id, row]));
  const seen = new Set<string>();
  for (const match of evidence.matches) {
    const home = byId.get(match.home?.external_id ?? "");
    const away = byId.get(match.away?.external_id ?? "");
    const scores = match.scores;
    if (!home || !away || home === away || scores?.home == null || scores.away == null || seen.has(match.external_id)) {
      continue;
    }
    seen.add(match.external_id);
    home.points += scores.home;
    away.points += scores.away;
    home.played++;
    away.played++;
  }
  return rows.sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
}

export default function DivisionStandings({ evidence }: { evidence?: DivisionEvidence }) {
  if (!evidence) {
    return (
      <section className="apa-card">
        <h2>Division standings</h2>
        <p>Verified division membership unavailable. Run an authorized history sync to recover division data.</p>
      </section>
    );
  }
  const rows = divisionStandings(evidence);
  const imported = rows.filter((row) => row.schedule_imported).length;
  return (
    <section className="apa-card">
      <h2>Division standings</h2>
      <p className="apa-muted">
        Synchronized points only · {rows.length}/{evidence.expected_team_count} teams · {imported} schedules imported
      </p>
      <p className="apa-muted">Incomplete results may change the ordering. Official tiebreakers are not applied.</p>
      <table>
        <thead>
          <tr>
            <th>Team</th>
            <th>Played</th>
            <th>Points</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.external_id}>
              <td>{row.name}</td>
              <td>{row.played}</td>
              <td>{row.points}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
