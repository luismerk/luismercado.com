import type { SnapshotTeam, ScheduleMatch, EvidenceMap, RosterPlayer, PlayerMatchCounts } from "../types/apa.ts";
import { isInteger } from "../types/apa.ts";
import { Link } from "react-router-dom";
import { lineupCombinations } from "./lineupCombinations";
import { HistoryEvidence } from "./OpponentEvidence";
import { isByeMatch } from "./byeMatch";

function RosterColumn({
  name,
  players,
  statistics,
}: {
  name?: string | null;
  players: RosterPlayer[];
  statistics?: (RosterPlayer & PlayerMatchCounts)[];
}) {
  const counts = new Map(
    (statistics || []).filter((player) => player.external_id).map((player) => [player.external_id, player]),
  );
  const combinations = lineupCombinations(players.map((player, id) => ({ ...player, id })));
  const totals = combinations.map((lineup) => lineup.total_skill);
  return (
    <div className="apa-scout-roster">
      <h3>{name}</h3>
      <p className="apa-muted">
        {players.length} players · {combinations.length} legal combinations
        {totals.length > 0 && ` · SL ${Math.min(...totals)}–${Math.max(...totals)}`}
      </p>
      <table className="apa-scout-table">
        <thead>
          <tr>
            <th scope="col">Player</th>
            <th scope="col">SL</th>
            <th scope="col">W/P</th>
            <th scope="col">Win %</th>
          </tr>
        </thead>
        <tbody>
          {players.map((player, index) => {
            const stats = counts.get(player.external_id);
            const played = stats?.matches_played;
            const won = stats?.matches_won;
            const known = isInteger(played) && isInteger(won) && played >= won && won >= 0;
            return (
              <tr key={player.external_id || index}>
                <td>
                  {player.alias_external_id ? (
                    <Link to={"/players/" + encodeURIComponent(player.alias_external_id)}>{player.name}</Link>
                  ) : (
                    player.name
                  )}
                </td>
                <td>{player.skill_level ?? "—"}</td>
                <td>{known ? `${won}/${played}` : "—"}</td>
                <td>{known && played > 0 ? `${Math.round((100 * won) / played)}%` : "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default function OpponentComparison({
  team,
  match,
  teams = [team],
  normalizedHistory = {},
}: {
  team: SnapshotTeam;
  match: ScheduleMatch;
  teams?: readonly SnapshotTeam[];
  normalizedHistory?: EvidenceMap;
}) {
  if (isByeMatch(match)) {
    return (
      <section className="apa-card apa-scout">
        <h2>Bye week — no opponent to scout</h2>
        <p>No opponent roster synchronization is needed.</p>
      </section>
    );
  }
  const side = [match.home, match.away].find((entry) => entry && entry.external_id !== team.external_id);
  const opponent = side && team.opponent_rosters?.[side.external_id];
  const statuses: Record<string, string> = {
    access_rejected: "APA rejected access to this opponent roster.",
    rate_limited: "APA rate limited the opponent request.",
    unsupported_response: "APA returned an unsupported opponent roster response.",
    unavailable: "APA opponent retrieval was unavailable.",
    roster_only: "Opponent roster synchronized; statistics unavailable.",
  };
  const status = statuses[opponent?.sync_status ?? ""];
  return (
    <section className="apa-card apa-scout">
      <h2>Matchup comparison</h2>
      <OpponentRosterComparison team={team} opponent={opponent} side={side} />
      <HistoryEvidence
        key={`${team.external_id}:${side?.external_id || ""}`}
        team={team}
        opponent={opponent}
        teams={teams}
        normalizedHistory={normalizedHistory}
      />
      {status && (
        <p role="status">
          {status}
          {opponent?.attempted_at && ` Last attempt: ${new Date(opponent.attempted_at).toLocaleString()}.`}
        </p>
      )}
      <RosterObservationDates team={team} opponent={opponent} />
    </section>
  );
}

function OpponentRosterComparison({
  team,
  opponent,
  side,
}: {
  team: SnapshotTeam;
  opponent: NonNullable<SnapshotTeam["opponent_rosters"]>[string] | undefined | null;
  side: ScheduleMatch["home"] | undefined;
}) {
  return (
    <div className="apa-scout-grid">
      <RosterColumn name={team.name} players={team.players || []} statistics={team.player_statistics?.players} />
      {opponent?.players?.length ? (
        <RosterColumn
          name={opponent.name || side?.name}
          players={opponent.players || []}
          statistics={opponent.player_statistics}
        />
      ) : (
        <div>
          <h3>{side?.name || "Opponent unavailable"}</h3>
          <p>
            No synchronized opponent roster. <Link to="/team">Synchronize teams</Link>.
          </p>
          <p className="apa-muted">
            Scouting imports upcoming opponents in bounded batches. Repeat team synchronization to fill missing rosters,
            then synchronize history.
          </p>
        </div>
      )}
    </div>
  );
}

function RosterObservationDates({
  team,
  opponent,
}: {
  team: SnapshotTeam;
  opponent?: import("../types/apa.ts").OpponentRoster | null;
}) {
  return (
    <p className="apa-muted">
      Own roster observed {new Date(team.last_seen_at ?? "").toLocaleString()}.
      {team.player_statistics?.synced_at &&
        ` Own statistics observed ${new Date(team.player_statistics.synced_at).toLocaleString()}.`}
      {opponent?.synced_at && ` Opponent observed ${new Date(opponent.synced_at).toLocaleString()}.`} W/P = wins/played.
      Unknown values are not zero. Combinations assume all players available and do not predict outcomes.
    </p>
  );
}
