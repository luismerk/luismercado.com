import type { PlayerId, SnapshotTeam } from "../types/apa.ts";
import type { Week } from "./SessionOutlookScreen";
import { recordAppearances } from "./sessionRotation";
import { planningPlayer, skillLabel } from "./lineupCombinations";

export function SessionPlayingTime({
  weeks,
  team,
  matchCount,
}: {
  weeks: Week[];
  team: SnapshotTeam;
  matchCount: number;
}) {
  const actual = new Map<PlayerId, number>();
  const projected = new Map<PlayerId, number>();
  let incomplete = 0;
  let unprojected = 0;
  for (const row of weeks) {
    if (row.match.scored || row.match.status === "COMPLETED") {
      const ids = row.actualLineupIds ?? [];
      recordAppearances(actual, ids);
      if (ids.length < 5) incomplete++;
    } else if (row.projection?.recommended) {
      recordAppearances(projected, row.projection.recommended.player_ids);
    } else {
      unprojected++;
    }
  }

  if (!matchCount || !team.players.length) return null;
  return (
    <section className="apa-card apa-outlook-playing-time" aria-label="Playing-time projection">
      <h2>Playing-time projection</h2>
      <p className="apa-muted">Current roster · imported completed appearances and recommended future lineups only.</p>
      <div className="apa-outlook-chart-scroll">
        <table className="apa-scout-table">
          <thead>
            <tr>
              <th scope="col">Player</th>
              <th scope="col">SL</th>
              <th scope="col">Played (known)</th>
              <th scope="col">Projected</th>
              <th scope="col">Total (known + projected)</th>
            </tr>
          </thead>
          <tbody>
            {team.players.map((player, index) => {
              const id = player.external_id || index;
              const played = actual.get(id) ?? 0;
              const forecast = projected.get(id) ?? 0;
              return (
                <tr key={id}>
                  <th scope="row">{player.name}</th>
                  <td>{skillLabel(planningPlayer(player))}</td>
                  <td>{played}</td>
                  <td>{forecast}</td>
                  <td>
                    <strong>{played + forecast}</strong>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {incomplete > 0 && (
        <p className="apa-muted">
          {incomplete} completed match(es) have fewer than five identifiable current-roster appearances. Missing
          appearances are not assumed.
        </p>
      )}
      {unprojected > 0 && (
        <p className="apa-muted">{unprojected} match(es) have no supported projected lineup and are excluded.</p>
      )}
      {weeks.length < matchCount && (
        <p className="apa-muted">Totals are partial while weekly projections are calculating.</p>
      )}
    </section>
  );
}
