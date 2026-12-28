import type { practiceStatistics } from "./practiceStatistics";
import { number } from "./practicePresentation";

export function NineBallEfficiency({ stats }: { stats: ReturnType<typeof practiceStatistics> }) {
  return (
    <section className="apa-card">
      <h2>9-ball efficiency by rack outcome</h2>
      <div className="apa-stat-table-wrap" tabIndex={0} aria-label="9-ball efficiency by rack outcome">
        <table className="apa-stat-table">
          <thead>
            <tr>
              <th scope="col">Metric</th>
              {stats.nineBallByOutcome.map((row) => (
                <th key={row.label} scope="col">
                  {row.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(
              [
                ["Recorded racks", "racks", ""],
                ["Points per rack", "pointsPerRack", ""],
                ["Point differential per rack", "differentialPerRack", ""],
                ["Share of awarded points", "pointShare", "%"],
                ["Points per completed inning", "pointsPerInning", ""],
                ["Racks eligible for inning rate", "eligibleRacks", ""],
              ] as const
            ).map(([label, key, suffix]) => (
              <tr key={key}>
                <th scope="row">{label}</th>
                {stats.nineBallByOutcome.map((row) => (
                  <td key={row.label}>{number(row[key], suffix)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="apa-muted">
        Completed racks only. Point share divides points earned by points awarded to either player; dead balls are
        excluded. Inning efficiency divides points in positive-inning racks by their total completed innings.
        Shooting-turn and offensive-only inning rates are unavailable because historical turns and defensive innings are
        not separately recorded.
      </p>
    </section>
  );
}
