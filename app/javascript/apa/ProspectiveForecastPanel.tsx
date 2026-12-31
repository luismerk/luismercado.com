import type { ProspectiveForecastReport } from "../types/apaAnalytics";

const percent = (value: number) => (value * 100).toFixed(1) + "%";
const date = (value: string) => new Date(value).toLocaleString();

export default function ProspectiveForecastPanel({ report }: { report: ProspectiveForecastReport }) {
  return (
    <section className="apa-card">
      <h2>Prospective forecasts</h2>
      <p>
        Collection configuration: <strong>{report.enabled ? "Enabled" : "Disabled"}</strong>
      </p>
      <p className="apa-muted">
        Configuration does not confirm scheduler activity. Forecasts are conditional on predicted pairings; actual
        results are not evaluated here.
      </p>
      <p>
        <strong>{report.total}</strong> stored forecasts
      </p>
      {report.total === 0 ? (
        <p>No prospective forecasts captured yet.</p>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table>
            <thead>
              <tr>
                <th>Match</th>
                <th>Captured</th>
                <th>Scheduled start</th>
                <th>Model / scenario</th>
                <th>Win</th>
                <th>Tie</th>
                <th>Loss</th>
              </tr>
            </thead>
            <tbody>
              {report.forecasts.map((forecast) => (
                <tr key={forecast.id}>
                  <td>
                    {forecast.team_external_id} vs {forecast.opponent_team_external_id} · #{forecast.match_external_id}
                  </td>
                  <td>{date(forecast.captured_at)}</td>
                  <td>{date(forecast.scheduled_start_at)}</td>
                  <td>
                    {forecast.model_version} · {forecast.strategy} / {forecast.lineup_approach}
                    {forecast.allow_conditional ? " / conditional" : ""}
                  </td>
                  <td>{percent(forecast.win_probability)}</td>
                  <td>{percent(forecast.tie_probability)}</td>
                  <td>{percent(forecast.loss_probability)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {report.total > report.forecasts.length && (
        <p>
          Showing latest {report.forecasts.length} of {report.total} forecasts.
        </p>
      )}
    </section>
  );
}
