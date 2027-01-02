import type { ScheduleMatch, PlayerId, LineupPlayer } from "../types/apa.ts";
import type { Lineup } from "./lineupCombinations.ts";
import type { ProjectedLineup } from "./lineupProjection.ts";
import { formatProjectedScore, formatMatchupScore, matchupSummary } from "./lineupProjection";
import { predictionEvidence } from "./predictionEvidence";
import { predictMatchup } from "./matchupPrediction";
import { skillLabel } from "./lineupCombinations";
import { ScenarioBreakdown } from "./LineupScenario";
import { LineupStability } from "./LineupStability";

function lineupOutlook(favored: number, margin: number) {
  if (favored) {
    return "Favorable lineups available";
  }
  return margin < -1e-9 ? "Underdog matchup" : "No recommended pairing favored";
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
  pathToVictory: ProjectedLineup<Lineup<PlayerId>>;
  strategy: string;
  setStrategy: (strategy: string) => void;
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
  const preview = candidates[0];
  if (!preview || !("projection" in preview) || !preview.projection.optimalPairing) {
    return null;
  }
  const pairing = preview.projection.optimalPairing;
  const selected = preferred.length === 5 && preview.player_ids.every((id) => preferred.includes(id));
  const rank = 0;
  return (
    <section className="apa-card apa-strategy-recommendation">
      <h2>Team outlook</h2>
      <h3 data-tone={favored ? "positive" : "negative"}>
        {lineupOutlook(favored, pairing.score - pairing.opponentScore)}
      </h3>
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
      <h3>{strategyLabels[strategy]} · Pairing preview</h3>
      <p>
        <strong>{formatProjectedScore(pairing.mostLikelyScores)}</strong> · {preview.total_skill}/23 skill ·{" "}
        {preview.seniors}/2 seniors
      </p>
      <p>
        Scenario win probability: <strong>{(pairing.winProbability * 100).toFixed(1)}%</strong>
      </p>
      <ScenarioBreakdown
        lineup={preview}
        pairing={pairing}
        playerById={playerById}
        opponents={opponents}
        predictions={predictions}
      />
      <p className="apa-muted">
        Pairing preview assumes the opposing players and suggested matchups occur. Best worst-case margin chooses the
        lineup with the strongest downside protection and shows its best evidence-backed pairing. Bonus points excluded.
      </p>
      <LineupStability
        candidates={candidates.filter(
          (candidate): candidate is ProjectedLineup<Lineup<PlayerId>> =>
            "projection" in candidate && candidate.projection.optimalPairing !== null,
        )}
        predictions={predictions}
        playerById={playerById}
      />
      <details className="apa-muted">
        <summary>All-pairings risk and alternatives</summary>
        <p>
          {favored}/{candidates.length} legal lineups have a favorable recommended pairing.
        </p>
        <p>Best average lineup across all pairings: {formatProjectedScore(bestAverage.projection.mostLikelyScores)}.</p>
        {pathToVictory.projection.bestPairing && (
          <p>Best-margin pairing: {formatProjectedScore(pathToVictory.projection.bestPairing.mostLikelyScores)}.</p>
        )}
        <p>Actual opponent attendance and captain choices can differ.</p>
      </details>
      {match && (
        <div className="apa-strategy-actions">
          <button
            type="button"
            className={selected ? "" : "apa-secondary"}
            aria-pressed={selected}
            onClick={() => setPreferred(preview.player_ids)}
          >
            {selected ? "Strategy lineup selected" : "Select strategy lineup"}
          </button>
          {selected && (
            <button type="button" disabled={saving} onClick={save}>
              Save strategy plan
            </button>
          )}
          <span role="status">{selected ? `Selected lineup #${rank + 1} · Save plan to keep selection.` : ""}</span>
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
  const pairing = recommended.projection.optimalPairing;
  if (!pairing) return null;
  return (
    <section className="apa-card apa-strategy-recommendation">
      <div className="apa-projection-toolbar">
        <h2>Recommended lineup</h2>
        <span className="apa-strategy-tag">{strategyLabels[strategy]}</span>
      </div>
      <div className="apa-strategy-metrics">
        <div>
          <strong>{formatProjectedScore(pairing.mostLikelyScores)}</strong>
          <span>
            Most likely final score (recommended pairing, us – them) ·{" "}
            {(pairing.mostLikelyProbability * 100).toFixed(1)}%{pairing.mostLikelyScores.length > 1 ? " each" : ""}
          </span>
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
            ["Win", pairing.winProbability],
            ["Tie", pairing.tieProbability],
            ["Loss", pairing.lossProbability],
          ] as const
        ).map(([label, p]) => (
          <div key={label}>
            <strong>{(p * 100).toFixed(1)}%</strong>
            <span>{label} probability</span>
          </div>
        ))}
      </div>
      <p className="apa-muted">
        All-pairings risk (same lineup): {formatProjectedScore(recommended.projection.mostLikelyScores)} ·{" "}
        {(recommended.projection.winProbability * 100).toFixed(1)}% win across all legal opposing pairings.
      </p>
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
        Own-player evidence: {Math.round(pairing.ownCoverage * 5)}/5 · Opponent evidence:{" "}
        {Math.round(pairing.opponentCoverage * 5)}/5.
        {pairing.ownCoverage < 1 &&
          " Conditional estimate: some players lack personal results at their planning skill level."}{" "}
        Uncovered matchups use the prior. These are coverage rates, not confidence levels. Small differences between
        lineups may not be meaningful.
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
