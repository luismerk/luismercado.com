import type { practiceStatistics } from "./practiceStatistics";
import { number } from "./practicePresentation";
import { ConsistencyDetails } from "./ConsistencyDetails";

export function PracticeConsistency({ stats }: { stats: ReturnType<typeof practiceStatistics> }) {
  return (
    <section className="apa-card">
      <h2>Consistency and streaks</h2>
      <p className="apa-muted">Last {stats.consistency.recentResults.length} qualifying racks, oldest to newest.</p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(28px, 1fr))", gap: 4 }}>
        {stats.consistency.recentResults.map((result, index) => (
          <span
            key={index}
            aria-label={"Rack " + (index + 1) + ": " + (result === "W" ? "Win" : "Loss")}
            style={{
              textAlign: "center",
              padding: 4,
              borderRadius: 4,
              border: "1px solid currentColor",
              background: result === "W" ? "rgba(22, 131, 75, .2)" : "rgba(190, 55, 55, .2)",
            }}
          >
            {result}
          </span>
        ))}
      </div>
      <div className="apa-metrics apa-practice-metrics">
        {(
          [
            [
              "Current streak",
              Math.abs(stats.consistency.currentStreak) + (stats.consistency.currentStreak > 0 ? " W" : " L"),
            ],
            ["Longest win streak", stats.longest],
            ["Longest loss streak", stats.consistency.longestLossStreak],
          ] as const
        ).map(([label, value]) => (
          <div key={label} className="apa-card">
            <strong>{value}</strong>
            <span>{label}</span>
          </div>
        ))}
      </div>
      <ConsistencyDetails consistency={stats.consistency} />
      <h3>Session progression</h3>
      <p className="apa-muted">
        First versus last half of qualifying racks in {stats.consistency.progression.sessions} finished sessions.
        Single-rack sessions and odd middle racks are excluded.
      </p>
      {(["early", "late"] as const).map((key) => {
        const row = stats.consistency.progression[key];
        const rate = row.racks ? (row.wins * 100) / row.racks : null;
        return (
          <div key={key}>
            <p>
              {key === "early" ? "Early session" : "Late session"}: {row.wins}/{row.racks} wins · {number(rate, "%")}
            </p>
            {rate != null && (
              <div className="apa-practice-bar" aria-hidden="true">
                <div style={{ width: rate + "%" }} />
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
}
