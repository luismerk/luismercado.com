import type { DatasetCoverage } from "../types/apaAnalytics.ts";
export default function DatasetCoveragePanel({
  broad,
  focused,
}: {
  broad?: DatasetCoverage;
  focused?: DatasetCoverage;
}) {
  const number = (value: number) => (Number.isFinite(value) ? value.toLocaleString() : "—");
  const share = (part: number, total: number) =>
    Number.isFinite(part) && total > 0 ? ((100 * part) / total).toFixed(1) + "%" : "—";
  return (
    <section className="apa-card apa-strategy-analysis">
      <h2>Prediction dataset coverage</h2>
      <p className="apa-muted">
        Compare all imported individual results with the subset relevant to your teams and verified divisions. Counts
        represent individual matches, not player perspectives.
      </p>
      {!broad || !focused ? (
        <p>Focused coverage is not available yet. Refresh after the dataset API is updated.</p>
      ) : (
        <>
          <div className="apa-projection-scroll">
            <table className="apa-ranking-table">
              <thead>
                <tr>
                  <th>Coverage</th>
                  <th>Broad</th>
                  <th>Focused</th>
                  <th>Retained</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ["stored", "Stored matches"],
                  ["eligible", "Valid dated matches"],
                  ["excluded", "Quality exclusions"],
                ].map(([key, label]) => {
                  const a = broad[key] ?? 0;
                  const b = focused[key] ?? 0;
                  return (
                    <tr key={key}>
                      <td>{label}</td>
                      <td>{number(a)}</td>
                      <td>{number(b)}</td>
                      <td>{share(b, a)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p>
            <strong>{number((broad.eligible ?? 0) - (focused.eligible ?? 0))}</strong> valid individual matches outside
            the focused scope.
          </p>
          <p className="apa-muted">
            Scope exclusions are not data-quality failures. Focused coverage reflects currently imported rosters and
            verified division checkpoints, not proof of complete historical coverage. Production predictions and stored
            records are unchanged.
          </p>
        </>
      )}
    </section>
  );
}
