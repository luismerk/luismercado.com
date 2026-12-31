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
  showAll: boolean;
  playerById: Map<PlayerId, LineupPlayer>;
  signed: (n: number) => string;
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
  showAll,
  playerById,
  signed,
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
          <summary>How projections work</summary>All {opposingLineups.length} legal opposing lineups and their pairings
          are equally weighted. Both players’ eligible historical results contribute, with shared encounters counted
          once. Unknown matchups use a uniform prior over six legal score pairs. Range shows extremes of expected score
          margins, not actual outcome bounds. Same-SL evidence measures the share of pairings with at least one valid
          points result against that opponent skill level. Integer score probabilities are convolved assuming
          independent individual results conditional on each pairing. The displayed final score is the mode; margins are
          expected values. Ties refer to equal points before any tiebreak. Bonus points excluded; attendance and captain
          decisions unknown. Estimates are provisional.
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
            signed={signed}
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
  signed: (n: number) => string;
  setPreferred: import("react").Dispatch<import("react").SetStateAction<PlayerId[]>>;
};

function LineupRankingTable({
  projected,
  match,
  candidates,
  showAll,
  preferred,
  playerById,
  signed,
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
                    {"projection" in lineup && (
                      <>
                        <td>
                          <strong>
                            {formatProjectedScore(
                              lineup.projection.mostLikelyScores,
                              lineup.projection.average,
                              lineup.projection.opponentAverage,
                            )}
                          </strong>
                          <br />
                          <small>Win {(lineup.projection.winProbability * 100).toFixed(1)}%</small>
                        </td>
                        <td data-tone={lineupTone(lineup.projection.margin)}>{signed(lineup.projection.margin)}</td>
                        <td>
                          {signed(lineup.projection.worstMargin)} to {signed(lineup.projection.bestMargin)}
                        </td>
                        <td>{Math.round(lineup.projection.sameLevelCoverage * 100)}%</td>
                      </>
                    )}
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
                  {projected && "projection" in lineup && (
                    <tr className="apa-ranking-preview-row">
                      <td colSpan={match ? 9 : 8}>
                        <details className="apa-ranking-preview">
                          <summary>Lineup #{index + 1} · View full matchups</summary>
                          <LineupScenario
                            lineup={lineup}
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
            <th>Most likely final (us – them)</th>
            <th>Margin</th>
            <th>Margin range</th>
            <th>Same-SL coverage</th>
          </>
        )}
        {match && <th>Plan</th>}
      </tr>
    </thead>
  );
}
