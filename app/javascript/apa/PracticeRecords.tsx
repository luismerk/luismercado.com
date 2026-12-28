import type { practiceStatistics } from "./practiceStatistics";
import { number } from "./practicePresentation";

type Props = {
  stats: ReturnType<typeof practiceStatistics>;
  busy: boolean;
  onOpenMatch: (id: number) => void;
};

export function PracticeRecords({ stats, busy, onOpenMatch }: Props) {
  return (
    <section className="apa-card">
      <h2>Personal records</h2>
      <p className="apa-muted">
        Best results within the selected filters. Missing scratch counts interrupt scratch-free streaks.
      </p>
      <div className="apa-metrics apa-practice-metrics">
        {(
          [
            ["Longest rack win streak", stats.longest],
            ["Longest match win streak", stats.records.longestMatchStreak],
            ["Fewest innings in an 8-ball win", stats.records.fewestWinningInnings],
            ["Most 9-ball points in a rack", stats.records.mostPoints],
            ["Best 9-ball points per inning", number(stats.records.bestPointsPerInning)],
            ["Best match 9-ball points per inning", number(stats.records.bestMatchPointsPerInning)],
            ["Longest scratch-free rack streak", stats.records.longestScratchFree],
            ["Most racks in one day", stats.records.mostRacksPerDay],
            ["Recorded 8-balls on the break", stats.records.eightOnBreak],
          ] as const
        ).map(([label, value]) => (
          <div key={label} className="apa-card">
            <strong>{value ?? "—"}</strong>
            <span>{label}</span>
          </div>
        ))}
      </div>
      <h3>Record dates</h3>
      {!stats.milestones.length && <p className="apa-muted">No qualifying discipline records yet.</p>}
      {stats.milestones.map((row) => (
        <div key={row.label} className="apa-card">
          <strong>{row.label}</strong>
          <p>{row.label === "First recorded 8-ball on the break" ? row.date : number(row.value) + " · " + row.date}</p>
          <button type="button" className="apa-secondary" disabled={busy} onClick={() => onOpenMatch(row.matchId)}>
            View source match
          </button>
        </div>
      ))}
      <p className="apa-muted">
        Record dates show when the best result was first achieved within the selected filters. Daily totals link to the
        last qualifying rack’s match on that day. Match efficiency uses finished non-rotating 9-ball matches and only
        positive-inning racks. Match streaks exclude rotating sessions.
      </p>
    </section>
  );
}
