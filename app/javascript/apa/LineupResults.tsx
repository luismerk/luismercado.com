import { Fragment } from "react";
import type { ScheduleMatch, PlayerId, LineupPlayer } from "../types/apa.ts";
import type { Lineup } from "./lineupCombinations.ts";
import type { ProjectedLineup } from "./lineupProjection.ts";
import { formatProjectedScore } from "./lineupProjection";
import { skillLabel } from "./lineupCombinations";
import { LineupScenario } from "./LineupScenario";
import type { ScenarioContext } from "./LineupScenario";
import { lineupTone } from "./LineupRecommendations";

type LineupResultsProps = ScenarioContext & {
  recommended: ProjectedLineup<Lineup<PlayerId>>;
  candidates: (Lineup<PlayerId> | ProjectedLineup<Lineup<PlayerId>>)[];
  match: ScheduleMatch | undefined;
  saving: boolean;
  save: () => Promise<void>;
  message: string;
  preferred: PlayerId[];
  setPreferred: import("react").Dispatch<import("react").SetStateAction<PlayerId[]>>;
  available: number;
  required: PlayerId[];
  projected: boolean;
  strategyLabels: Record<string, string>;
  strategy: string;
  opposingLineups: Lineup<number>[];
  opponentWeights: { source: "historical" | "uniform"; sampleSize: number };
  showAll: boolean;
  playerById: Map<PlayerId, LineupPlayer>;
  setShowAll: import("react").Dispatch<import("react").SetStateAction<boolean>>;
};

export function LineupResults({
  recommended,
  candidates,
  match,
  saving,
  save,
  message,
  preferred,
  setPreferred,
  available,
  required,
  projected,
  strategyLabels,
  strategy,
  opposingLineups,
  opponentWeights,
  showAll,
  playerById,
  setShowAll,
  opponents,
  predictions,
}: LineupResultsProps) {
  return (
    <section className="apa-card apa-lineup-results" aria-live="polite">
      <div className="apa-projection-toolbar">
        <h2>
          {recommended ? "Compare alternative lineups" : "Available lineups"} <small>{candidates.length} valid</small>
        </h2>
        {match && (
          <button type="button" disabled={saving} onClick={save}>
            Save plan
          </button>
        )}
      </div>
      {message && <p role="status">{message}</p>}
      {preferred.length > 0 &&
        !candidates.some(
          (lineup) =>
            lineup.player_ids.length === preferred.length && lineup.player_ids.every((id) => preferred.includes(id)),
        ) && (
          <p role="alert">
            Saved lineup no longer fits.{" "}
            <button type="button" onClick={() => setPreferred([])}>
              Clear lineup
            </button>
          </p>
        )}
      <p className="apa-muted">
        {available} available · {required.length} required ·{" "}
        {projected ? "Ranked by " + strategyLabels[strategy].toLowerCase() : "Ranked by skill total"}
      </p>
      {projected && (
        <details className="apa-muted">
          <summary>How projections work</summary>Each lineup is ranked using its evidence-backed recommended pairing for
          the selected strategy, just like Session Outlook. The score and win probability assume that pairing occurs.
          All-pairings risk uses{" "}
          {opponentWeights.source === "historical"
            ? "smoothed historical usage from " + opponentWeights.sampleSize + " prior complete matches"
            : "equal weighting because usable opponent lineup history is unavailable"}{" "}
          across {opposingLineups.length} legal opposing lineups. Pairing order stays uniform. Worst-margin pairing is
          selected by lowest expected margin, not the worst possible actual outcome. Both players’ eligible historical
          results contribute, with shared encounters counted once. The skill-conditioned prior uses historical
          population scores excluding both players. Without eligible history, the prior is uniform over six legal score
          pairs. Own and opponent evidence counts refer to the recommended five individual matches. Integer score
          probabilities are convolved assuming independent individual results conditional on each pairing. Ties refer to
          equal points before any tiebreak. Bonus points excluded; attendance and captain decisions unknown. Estimates
          are provisional.
        </details>
      )}
      {!candidates.length ? (
        <p>No legal five-player lineup fits these selections.</p>
      ) : (
        <>
          <LineupRankingTable
            projected={projected}
            match={match}
            candidates={candidates}
            showAll={showAll}
            preferred={preferred}
            playerById={playerById}
            setPreferred={setPreferred}
            opponents={opponents}
            predictions={predictions}
          />
          {candidates.length > 5 && (
            <button type="button" className="apa-secondary apa-ranking-expand" onClick={() => setShowAll((v) => !v)}>
              {showAll ? "Show top 5" : "Show all " + candidates.length + " lineups"}
            </button>
          )}
        </>
      )}
    </section>
  );
}

type LineupRankingTableProps = ScenarioContext & {
  projected: boolean;
  match: ScheduleMatch | undefined;
  candidates: (Lineup<PlayerId> | ProjectedLineup<Lineup<PlayerId>>)[];
  showAll: boolean;
  preferred: PlayerId[];
  playerById: Map<PlayerId, LineupPlayer>;
  setPreferred: import("react").Dispatch<import("react").SetStateAction<PlayerId[]>>;
};

function LineupRankingTable({
  projected,
  match,
  candidates,
  showAll,
  preferred,
  playerById,
  setPreferred,
  opponents,
  predictions,
}: LineupRankingTableProps) {
  return (
    <div className="apa-projection-scroll">
      <table className="apa-ranking-table">
        <LineupRankingHeader projected={projected} match={match} />
        <tbody>
          {candidates
            .map((lineup, index) => ({ lineup, index }))
            .filter(
              ({ lineup, index }) =>
                showAll ||
                index < 5 ||
                (preferred.length === 5 && lineup.player_ids.every((id) => preferred.includes(id))),
            )
            .map(({ lineup, index }) => {
              const chosen = preferred.length === 5 && lineup.player_ids.every((id) => preferred.includes(id));
              const projection = "projection" in lineup ? lineup.projection : null;
              const pairing = projection?.optimalPairing;
              return (
                <Fragment key={lineup.player_ids.join("-")}>
                  <tr data-chosen={chosen}>
                    <td>{index + 1}</td>
                    <td>
                      <div className="apa-ranking-players">
                        {lineup.player_ids.map((id) => {
                          const p = playerById.get(id);
                          if (!p) {
                            return null;
                          }
                          return (
                            <span key={id} title={p.name}>
                              {p.name.split(" ").at(-1)} <b>{skillLabel(p)}</b>
                            </span>
                          );
                        })}
                      </div>
                    </td>
                    <td>{lineup.total_skill}/23</td>
                    <td>{lineup.seniors}</td>
                    {projected &&
                      (pairing && projection ? (
                        <>
                          <td data-tone={lineupTone(pairing.score - pairing.opponentScore)}>
                            <strong>{formatProjectedScore(pairing.mostLikelyScores)}</strong>
                            <br />
                            <small>Win {(pairing.winProbability * 100).toFixed(1)}%</small>
                          </td>
                          <td>
                            {formatProjectedScore(projection.mostLikelyScores)}
                            <br />
                            <small>Win {(projection.winProbability * 100).toFixed(1)}%</small>
                          </td>
                          <td>
                            {projection.worstPairing
                              ? formatProjectedScore(projection.worstPairing.mostLikelyScores)
                              : "—"}
                          </td>
                          <td>
                            Own {Math.round(pairing.ownCoverage * 5)}/5
                            <br />
                            <small>Opponent {Math.round(pairing.opponentCoverage * 5)}/5</small>
                          </td>
                        </>
                      ) : (
                        <td colSpan={4}>Projection unavailable</td>
                      ))}
                    {match && (
                      <td>
                        <button
                          type="button"
                          className="apa-secondary"
                          aria-pressed={chosen}
                          onClick={() => setPreferred(lineup.player_ids)}
                        >
                          {chosen ? "Selected" : "Select"}
                        </button>
                      </td>
                    )}
                  </tr>
                  {projected && "projection" in lineup && pairing && (
                    <tr className="apa-ranking-preview-row">
                      <td colSpan={match ? 9 : 8}>
                        <details className="apa-ranking-preview">
                          <summary>Lineup #{index + 1} · View full matchups</summary>
                          <LineupScenario
                            lineup={lineup}
                            recommendedPairing={pairing}
                            playerById={playerById}
                            opponents={opponents}
                            predictions={predictions}
                          />
                        </details>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
        </tbody>
      </table>
    </div>
  );
}

function LineupRankingHeader({ projected, match }: Pick<LineupRankingTableProps, "projected" | "match">) {
  return (
    <thead>
      <tr>
        <th>#</th>
        <th>Players</th>
        <th>Skill total</th>
        <th>Seniors</th>
        {projected && (
          <>
            <th>Recommended pairing (us – them)</th>
            <th>All-pairings risk</th>
            <th>Worst-margin pairing</th>
            <th>Player / opponent evidence</th>
          </>
        )}
        {match && <th>Plan</th>}
      </tr>
    </thead>
  );
}
