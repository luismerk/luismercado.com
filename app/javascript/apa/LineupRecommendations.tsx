import type { ScheduleMatch, PlayerId, LineupPlayer } from "../types/apa.ts";
import type { Lineup } from "./lineupCombinations.ts";
import type { ProjectedLineup } from "./lineupProjection.ts";
import { formatProjectedScore, formatMatchupScore, matchupSummary } from "./lineupProjection";
import { predictionEvidence } from "./predictionEvidence";
import { predictMatchup } from "./matchupPrediction";
import { skillLabel } from "./lineupCombinations";

function lineupOutlook(favored: number, margin: number) {
  if (favored) {
    return "Favorable lineups available";
  }
  return margin < -1e-9 ? "Underdog matchup" : "No lineup favored on average";
}

export function lineupTone(margin: number) {
  if (margin > 1e-9) {
    return "positive";
  }
  return margin < -1e-9 ? "negative" : "even";
}

export function TeamProjectionOutlook({
  favored,
  bestAverage,
  candidates,
  signed,
  pathToVictory,
  strategy,
  setStrategy,
  strategyLabels,
  playerById,
  opponents,
  predictions,
  match,
  setPreferred,
  preferred,
  saving,
  save,
  message,
}: {
  favored: number;
  bestAverage: ProjectedLineup<Lineup<PlayerId>>;
  candidates: (Lineup<PlayerId> | ProjectedLineup<Lineup<PlayerId>>)[];
  signed: (n: number) => string;
  pathToVictory: ProjectedLineup<Lineup<PlayerId>>;
  strategy: string;
  setStrategy: import("react").Dispatch<import("react").SetStateAction<string>>;
  strategyLabels: Record<string, string>;
  playerById: Map<PlayerId, LineupPlayer>;
  opponents: (LineupPlayer & { id: number; skill_level: number })[];
  predictions: Map<PlayerId, Map<number, ReturnType<typeof predictMatchup>>>;
  match: ScheduleMatch | undefined;
  preferred: PlayerId[];
  saving: boolean;
  save: () => Promise<void>;
  message: string;
  setPreferred: import("react").Dispatch<import("react").SetStateAction<PlayerId[]>>;
}) {
  if (!pathToVictory.projection.bestPairing) {
    return null;
  }
  const selected = preferred.length === 5 && pathToVictory.player_ids.every((id) => preferred.includes(id));
  const rank = candidates.findIndex((lineup) => pathToVictory.player_ids.every((id) => lineup.player_ids.includes(id)));
  return (
    <section className="apa-card apa-strategy-recommendation">
      <h2>Team outlook</h2>
      <h3 data-tone={favored ? "positive" : "negative"}>{lineupOutlook(favored, bestAverage.projection.margin)}</h3>
      <div className="apa-strategy-metrics">
        <div>
          <strong>
            {favored}/{candidates.length}
          </strong>
          <span>Lineups favored on average</span>
        </div>
        <div>
          <strong>{signed(bestAverage.projection.margin)}</strong>
          <span>Best average margin</span>
        </div>
        <div>
          <strong>{signed(pathToVictory.projection.bestMargin)}</strong>
          <span>Best pairing margin</span>
        </div>
      </div>
      <p className="apa-muted">
        {pathToVictory.projection.bestMargin > 1e-9
          ? "At least one legal pairing has a positive projected margin."
          : "No legal pairing has a positive projected margin."}{" "}
        This is an estimate, not a limit on actual results.
      </p>
      <label className="apa-live-select">
        Ranking strategy
        <select value={strategy} onChange={(e) => setStrategy(e.target.value)}>
          {Object.entries(strategyLabels).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <h3>{pathToVictory.projection.bestMargin > 1e-9 ? "Path to victory" : "Best available pairing"}</h3>
      <p>
        <strong>
          {formatProjectedScore(
            pathToVictory.projection.bestPairing.mostLikelyScores,
            pathToVictory.projection.bestPairing.score,
            pathToVictory.projection.bestPairing.opponentScore,
          )}
        </strong>{" "}
        · {pathToVictory.total_skill}/23 skill · {pathToVictory.seniors}/2 seniors
      </p>
      <p>
        Scenario win probability:{" "}
        <strong>{(pathToVictory.projection.bestPairing.winProbability * 100).toFixed(1)}%</strong>
      </p>
      <VictoryPairings
        pathToVictory={pathToVictory}
        playerById={playerById}
        opponents={opponents}
        predictions={predictions}
      />
      <p className="apa-muted">
        Best-case expected pairing assumes opponent attendance and cooperation; not a guaranteed result. The win
        probability is conditional on this pairing. Bonus points excluded.
      </p>
      {match && (
        <div className="apa-strategy-actions">
          <button
            type="button"
            className={selected ? "" : "apa-secondary"}
            aria-pressed={selected}
            onClick={() => setPreferred(pathToVictory.player_ids)}
          >
            {selected ? "Best-case lineup selected" : "Select best-case lineup"}
          </button>
          {selected && (
            <button type="button" disabled={saving} onClick={save}>
              Save best-case plan
            </button>
          )}
          <span role="status">
            {selected ? `Selected lineup #${rank + 1} · Save plan to keep selection.` : ""}
          </span>
          {selected && message && <span>{message}</span>}
        </div>
      )}
    </section>
  );
}

type RecommendedLineupProps = {
  strategyLabels: Record<string, string>;
  strategy: string;
  recommended: ProjectedLineup<Lineup<PlayerId>>;
  playerById: Map<PlayerId, LineupPlayer>;
  match: ScheduleMatch | undefined;
  selectedRank: number;
  setPreferred: import("react").Dispatch<import("react").SetStateAction<PlayerId[]>>;
  saving: boolean;
  save: () => Promise<void>;
  message: string;
};

export function RecommendedLineup({
  strategyLabels,
  strategy,
  recommended,
  playerById,
  match,
  selectedRank,
  setPreferred,
  saving,
  save,
  message,
}: RecommendedLineupProps) {
  return (
    <section className="apa-card apa-strategy-recommendation">
      <div className="apa-projection-toolbar">
        <h2>Recommended lineup</h2>
        <span className="apa-strategy-tag">{strategyLabels[strategy]}</span>
      </div>
      <div className="apa-strategy-metrics">
        <div>
          <strong>
            {formatProjectedScore(
              recommended.projection.mostLikelyScores,
              recommended.projection.average,
              recommended.projection.opponentAverage,
            )}
          </strong>
          <span>Most likely final score (us – them)</span>
        </div>
        <div>
          <strong>{recommended.total_skill}/23</strong>
          <span>Combined skill level</span>
        </div>
        <div>
          <strong>{recommended.seniors}/2</strong>
          <span>Senior players</span>
        </div>
      </div>
      <div className="apa-strategy-metrics">
        {(
          [
            ["Win", recommended.projection.winProbability],
            ["Tie", recommended.projection.tieProbability],
            ["Loss", recommended.projection.lossProbability],
          ] as const
        ).map(([label, p]) => (
          <div key={label}>
            <strong>{(p * 100).toFixed(1)}%</strong>
            <span>{label} probability</span>
          </div>
        ))}
      </div>
      <ul className="apa-strategy-roster">
        {recommended.player_ids.map((id) => {
          const p = playerById.get(id);
          if (!p) {
            return null;
          }
          return (
            <li key={id}>
              <span>
                {p.name}
                {p.provisional_skill && <small className="apa-provisional-label"> · Provisional</small>}
              </span>
              <span className="apa-team-skill" data-level={p.skill_level} title={String(skillLabel(p))}>
                {p.skill_level ?? "?"}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="apa-muted">
        Evidence coverage: {Math.round(recommended.projection.coverage * 100)}% of scenario matchups have historical
        points evidence; {Math.round(recommended.projection.sameLevelCoverage * 100)}% have same-SL evidence. Uncovered
        matchups use the prior. These are coverage rates, not confidence levels. Small differences between lineups may
        not be meaningful.
      </p>
      {match && (
        <div className="apa-strategy-actions">
          <button type="button" aria-pressed={selectedRank === 0} onClick={() => setPreferred(recommended.player_ids)}>
            {selectedRank === 0 ? "Recommended lineup selected" : "Use recommended lineup"}
          </button>
          <button type="button" className="apa-secondary" disabled={saving} onClick={save}>
            Save current plan
          </button>
        </div>
      )}
      {selectedRank >= 0 && (
        <p role="status" className="apa-muted">
          Current selection: lineup #{selectedRank + 1}
          {selectedRank !== 0 ? " (alternative)" : ""}. Save to keep your selection.
        </p>
      )}
      {message && <p role="status">{message}</p>}
    </section>
  );
}

export function MatchupSuggestions({
  matchupSuggestions,
  recommended,
}: {
  matchupSuggestions: {
    player: LineupPlayer;
    options: {
      sameLevel: number;
      other: LineupPlayer & { id: number; skill_level: number };
      p: ReturnType<typeof predictMatchup> | undefined;
    }[];
  }[];
  recommended: ProjectedLineup<Lineup<PlayerId>>;
}) {
  return (
    <section className="apa-card apa-strategy-favorable">
      <h2>Matchup suggestions by player</h2>
      <p className="apa-muted">
        Best estimated opponents for each available player. These are independent options, not a complete pairing plan.
        50% win probability is neutral.
      </p>
      <div className="apa-player-suggestions">
        {matchupSuggestions.map(({ player, options }) => (
          <article key={player.id} className="apa-player-suggestion">
            <div className="apa-projection-toolbar">
              <h3>
                <span className="apa-team-skill" data-level={player.skill_level} title={String(skillLabel(player))}>
                  {player.skill_level ?? "?"}
                </span>
                <span>
                  {player.name}
                  {player.provisional_skill && <small className="apa-provisional-label">Provisional SL3</small>}
                </span>
              </h3>
              {recommended?.player_ids.includes(player.id) && <small>Recommended lineup</small>}
            </div>
            {options.length ? (
              <>
                <ul className="apa-player-options">
                  {options.slice(0, 3).map(({ other, p }, index) => (
                    <li key={other.id}>
                      <span className="apa-option-rank">{index + 1}</span>
                      <div>
                        <strong>
                          {other.name} · SL {skillLabel(other)}
                        </strong>
                        <small>{predictionEvidence(p)}</small>
                      </div>
                      <div className="apa-matchup-result">
                        <strong data-tone={matchupSummary(p).tone}>
                          {Math.round(matchupSummary(p).winProbability * 100)}% win
                        </strong>
                        <small>{formatMatchupScore(p)}</small>
                      </div>
                    </li>
                  ))}
                </ul>
                <details hidden={options.length <= 3}>
                  <summary>{options.length - 3} more estimated opponents</summary>
                  <ul className="apa-player-options">
                    {options.slice(3).map(({ other, p }) => (
                      <li key={other.id}>
                        <div>
                          <strong>
                            {other.name} · SL {skillLabel(other)}
                          </strong>
                          <small>{predictionEvidence(p)}</small>
                        </div>
                        <div className="apa-matchup-result">
                          <strong data-tone={matchupSummary(p).tone}>
                            {Math.round(matchupSummary(p).winProbability * 100)}% win
                          </strong>
                          <small>{formatMatchupScore(p)}</small>
                        </div>
                      </li>
                    ))}
                  </ul>
                </details>
              </>
            ) : (
              <p className="apa-muted">No historical points evidence yet.</p>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}

function VictoryPairings({
  pathToVictory,
  playerById,
  opponents,
  predictions,
}: {
  pathToVictory: ProjectedLineup<Lineup<PlayerId>>;
  playerById: Map<PlayerId, LineupPlayer>;
  opponents: (import("../types/apa.ts").RosterPlayer &
    import("../types/apa.ts").PlanningPlayer & { id: number; skill_level: number })[];
  predictions: Map<PlayerId, Map<number, ReturnType<typeof predictMatchup>>>;
}) {
  return (
    <div className="apa-projection-scroll">
      <table className="apa-ranking-table">
        <thead>
          <tr>
            <th>Our player</th>
            <th>Target opponent</th>
            <th>Projected score</th>
            <th>Our win %</th>
            <th>Opponent win %</th>
          </tr>
        </thead>
        <tbody>
          {pathToVictory.player_ids.map((id, i) => {
            const p = playerById.get(id);
            const other = opponents.find((o) => o.id === pathToVictory.projection.bestPairing?.opponentIds[i]);
            const prediction = other ? predictions.get(id)?.get(other.id) : null;
            const summary = matchupSummary(prediction);
            if (!p || !other) {
              return null;
            }
            return (
              <tr key={id}>
                <td>
                  {p.name} · SL {skillLabel(p)}
                </td>
                <td>
                  {other.name} · SL {skillLabel(other)}
                </td>
                <td>
                  {formatMatchupScore(prediction)}
                  <small className="apa-muted"> · {predictionEvidence(prediction)}</small>
                </td>
                <td data-tone={summary.tone}>{(summary.winProbability * 100).toFixed(1)}%</td>
                <td>{((1 - summary.winProbability) * 100).toFixed(1)}%</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
