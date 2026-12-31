import type { SnapshotTeam, ScheduleMatch, EvidenceMap, RosterPlayer, LineupPlayer, PlayerId } from "../types/apa.ts";
import { timestamp } from "../types/apa.ts";
import { predictionEvidence } from "./predictionEvidence";
import { formatMatchupScore, matchupSummary, projectionTone } from "./lineupProjection";
import { useState } from "react";
import { Link } from "react-router-dom";
import { lineupMatchupPredictor } from "./lineupMatchupPredictions";
import type { predictTwoSided } from "./twoSidedPrediction";
import { knownSkill, planningPlayer, skillLabel } from "./lineupCombinations";

const percent = (value: number) => Math.round(value * 100) + "%";
const shortName = (player: RosterPlayer) => {
  const parts = player.name.trim().split(/\\s+/);
  return parts.length > 1 ? parts[0][0] + ". " + parts.slice(1).join(" ") : player.name;
};
const playerLabel = (player: RosterPlayer) =>
  player.alias_external_id ? (
    <Link title={player.name} to={"/players/" + encodeURIComponent(player.alias_external_id)}>
      {shortName(player)}
    </Link>
  ) : (
    <span title={player.name}>{shortName(player)}</span>
  );

export default function MatchupMatrix({
  team,
  match,
  teams,
  normalizedHistory,
  players,
}: {
  team: SnapshotTeam;
  match: ScheduleMatch;
  teams?: readonly SnapshotTeam[];
  normalizedHistory?: EvidenceMap;
  players: LineupPlayer[];
}) {
  const { auditRow, selected, metric, setMetric, opponents, matrix, setSelected } = matchupMatrixModel({
    match,
    team,
    teams,
    players,
    normalizedHistory,
  });
  const audit = auditRow?.cells.find((cell) => cell.other.external_id === selected?.opponentId);
  return (
    <section className="apa-card apa-scout">
      <div className="apa-projection-toolbar">
        <h2>Projected matchups</h2>
        <div className="apa-projection-toggle" aria-label="Projection metric">
          <button type="button" aria-pressed={metric === "points"} onClick={() => setMetric("points")}>
            Points
          </button>
          <button type="button" aria-pressed={metric === "win"} onClick={() => setMetric("win")}>
            Win %
          </button>
        </div>
      </div>
      {!opponents.length && (
        <p>
          No synchronized opponent players with known skill levels. <Link to="/team">Synchronize teams</Link>.
        </p>
      )}
      {opponents.length > 0 && !players.length && <p>No available players with known skill levels.</p>}
      {opponents.length > 0 && players.length > 0 && (
        <>
          <ProjectionTable opponents={opponents} matrix={matrix} metric={metric} setSelected={setSelected} />
          <div className="apa-evidence-legend">
            <span data-tone="positive">Above neutral</span>
            <span data-tone="even">Neutral</span>
            <span data-tone="negative">Below neutral</span>
            <span data-tone="unknown">No evidence</span>
          </div>
          <details className="apa-muted">
            <summary>About these estimates</summary>Click a cell for evidence. Provisional estimates use current own
            skill level and opponent-side results at the matchup skill levels. The historical score prior uses earlier
            results at these skill levels, excluding both players. Without eligible population history, the neutral
            prior weights all six legal integer scores equally, with 50% win probability. Undated and future matches
            excluded. Historical evidence decays with a provisional 365-day half-life. Missing data is not a loss.
            Opponent results are reversed into our scoring perspective.
          </details>
          {auditRow && audit?.prediction && (
            <MatchupEvidence auditRow={auditRow} audit={audit} setSelected={setSelected} />
          )}
        </>
      )}
    </section>
  );
}

type MatchupCell = { other: RosterPlayer & { skill_level: number }; prediction: ReturnType<typeof predictTwoSided> };
type MatchupRow = { player: LineupPlayer; cells: MatchupCell[] };
function ProjectionTable({
  opponents,
  matrix,
  metric,
  setSelected,
}: {
  opponents: MatchupCell["other"][];
  matrix: MatchupRow[];
  metric: string;
  setSelected: import("react").Dispatch<
    import("react").SetStateAction<{ playerId: PlayerId; opponentId: string | null | undefined } | null>
  >;
}) {
  return (
    <div className="apa-projection-scroll">
      <table className="apa-projection-matrix">
        <thead>
          <tr>
            <th scope="col">Our team</th>
            {opponents.map((other, index) => (
              <th scope="col" key={other.external_id || index}>
                {playerLabel(other)}
                <br />
                <small className="apa-projection-sl">{skillLabel(other)}</small>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {matrix.map(({ player, cells }) => (
            <tr key={player.id}>
              <th scope="row">
                {playerLabel(player)}
                <br />
                <small className="apa-projection-sl">{skillLabel(player)}</small>
              </th>
              {cells.map(({ other, prediction: p }, index) => {
                const value = metric === "points" ? matchupSummary(p).own : matchupSummary(p).winProbability;
                const baseline = metric === "points" ? 4 / 3 : 0.5;
                const count = p?.scoreDistribution?.sampleSize ?? 0;
                const opponentOnly = count > 0 && !p?.scoreDistribution.ownSampleSize;
                const tone = count ? projectionTone(value, baseline, 0.005) : "unknown";
                const label = metric === "points" ? formatMatchupScore(p) : percent(value);
                return (
                  <td key={other.external_id || index}>
                    <button
                      type="button"
                      className="apa-projection-cell"
                      data-tone={tone}
                      data-empty={!count}
                      disabled={!other.external_id}
                      aria-label={
                        player.name +
                        " versus " +
                        other.name +
                        ": " +
                        (count ? label : "No evidence") +
                        ", " +
                        count +
                        " matches" +
                        (opponentOnly ? ", opponent-only history" : "")
                      }
                      onClick={() => setSelected({ playerId: player.id, opponentId: other.external_id })}
                    >
                      <strong>{count ? label : "—"}</strong>
                      {opponentOnly && <small>Opponent only</small>}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function MatchupEvidence({
  auditRow,
  audit,
  setSelected,
}: {
  auditRow: MatchupRow;
  audit: MatchupCell;
  setSelected: import("react").Dispatch<
    import("react").SetStateAction<{ playerId: PlayerId; opponentId: string | null | undefined } | null>
  >;
}) {
  if (!audit.prediction) {
    return null;
  }
  return (
    <section className="apa-card">
      <div className="apa-roster-heading">
        <h3>
          {auditRow.player.name} vs {audit.other.name}
        </h3>
        <button type="button" className="apa-secondary" onClick={() => setSelected(null)}>
          Close details
        </button>
      </div>
      <p>Joint-score projection: {predictionEvidence(audit.prediction)}</p>
      <p className="apa-muted">
        Scores and results are shown from our side’s perspective; recorded opponent refers to the original historical
        record.
      </p>
      <p>
        All eligible observations: {audit.prediction.sampleSize} observations · effective N{" "}
        {audit.prediction.effectiveSampleSize.toFixed(1)} · {audit.prediction.sameLevelMatches} same opponent SL ·{" "}
        {audit.prediction.headToHeadMatches} direct same-SL · {audit.prediction.coverage} coverage
      </p>
      <p>
        Most likely score:{" "}
        {audit.prediction.scoreDistribution.sampleSize ? formatMatchupScore(audit.prediction) : "No evidence"} · Win
        probability:{" "}
        {audit.prediction.scoreDistribution.sampleSize
          ? percent(matchupSummary(audit.prediction).winProbability)
          : "No evidence"}
      </p>
      <div style={{ overflowX: "auto" }}>
        <table className="apa-scout-table">
          <thead>
            <tr>
              {[
                "Date",
                "Recorded opponent",
                "SL",
                "Result",
                "Points",
                "Base weight",
                "Recency",
                "Weight",
                "Source",
              ].map((label) => (
                <th key={label}>{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {audit.prediction.contributingMatches.map((row) => (
              <tr key={row.external_id}>
                <td>{new Date(timestamp(row.starts_at)).toLocaleDateString()}</td>
                <td>{row.opponent_name || row.opponent_external_id || "Unknown"}</td>
                <td>
                  {row.skill_level} / {row.opponent_skill_level}
                </td>
                <td>{row.won ? "Win" : "Loss"}</td>
                <td>
                  {row.points ?? "—"} / {row.opponent_points ?? "—"}
                </td>
                <td>{row.baseWeight}</td>
                <td>{(row.recency * 100).toFixed(1)}%</td>
                <td>{row.weight.toFixed(3)}</td>
                <td>
                  {row.evidencePerspective === "opponent" && <small>Opponent history (reversed) · </small>}
                  {row.match_external_id ? (
                    <a
                      href={
                        "https://league.poolplayers.com/Philadelphia/match/" + encodeURIComponent(row.match_external_id)
                      }
                      target="_blank"
                      rel="noreferrer"
                    >
                      APA #{row.match_external_id}
                    </a>
                  ) : (
                    "Unavailable"
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function matchupMatrixModel({
  match,
  team,
  teams,
  players,
  normalizedHistory,
}: {
  match: ScheduleMatch;
  team: SnapshotTeam;
  teams: readonly SnapshotTeam[] | undefined;
  players: LineupPlayer[];
  normalizedHistory: EvidenceMap | undefined;
}) {
  const [metric, setMetric] = useState("points");
  const [selected, setSelected] = useState<{ playerId: PlayerId; opponentId: string | null | undefined } | null>(null);
  const side = [match.home, match.away].find((entry) => entry && entry.external_id !== team.external_id);
  const opponent = side && team.opponent_rosters?.[side.external_id];
  const opponents = (opponent?.players || []).map(planningPlayer).filter(knownSkill);
  const predict = lineupMatchupPredictor({ teams: teams || [team], players, opponents, normalizedHistory, match });
  const matrix = players.map((player) => ({
    player,
    cells: opponents.map((other) => ({
      other,
      prediction: predict(player, other),
    })),
  }));
  const auditRow = matrix.find((row) => row.player.id === selected?.playerId);
  return { auditRow, selected, metric, setMetric, opponents, matrix, setSelected };
}
