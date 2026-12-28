import type { LeagueSnapshot, SnapshotTeam, ScheduleMatch, EvidenceMap, PlayerId } from "../types/apa.ts";
import { timestamp } from "../types/apa.ts";
import type { Lineup } from "./lineupCombinations.ts";
import type { ProjectedLineup } from "./lineupProjection.ts";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import "./compactProjections.css";
import LiveMatchStrategy from "./LiveMatchStrategy.tsx";
import MatchupMatrix from "./MatchupMatrix";
import OpponentComparison from "./OpponentComparison";
import TeamSelect from "./TeamSelect";
import { useSnapshotTeam } from "./useSnapshotTeam";
import {
  projectLineups,
  formatProjectedScore,
  formatMatchupScore,
  matchupSummary,
  compareMatchups,
} from "./lineupProjection";
import { predictionEvidence } from "./predictionEvidence";
import { crossSessionEvidence } from "./historyEvidence";
import { predictMatchup } from "./matchupPrediction";
import { filterLineups, lineupCombinations, knownSkill, planningPlayer, skillLabel } from "./lineupCombinations";

async function readJson<T extends { error?: string }>(path: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(path, {
    credentials: "same-origin",
    cache: "no-store",
    signal,
    headers: { Accept: "application/json" },
  });
  if (response.status === 401) {
    throw new Error("Your session expired. Sign in again.");
  }
  const result: T = await response.json();
  if (!response.ok) {
    throw new Error(result.error || "Unable to load lineups.");
  }
  return result;
}

export function TeamLineups({
  team,
  match,
  teams,
  normalizedHistory,
}: {
  team: SnapshotTeam;
  match?: ScheduleMatch;
  teams?: readonly SnapshotTeam[];
  normalizedHistory?: EvidenceMap;
}) {
  const [stage, setStage] = useState("prepare");
  const [unavailable, setUnavailable] = useState<PlayerId[]>([]);
  const [required, setRequired] = useState<PlayerId[]>([]);
  const players = team.players.map((player, id) => ({ ...player, id: player.external_id || id })).map(planningPlayer);
  const [preferred, setPreferred] = useState<PlayerId[]>([]);
  const [message, setMessage] = useState("");
  const [ready, setReady] = useState(!match);
  const [saving, setSaving] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [strategy, setStrategy] = useState("margin");
  const path =
    match && `/api/teams/${encodeURIComponent(team.external_id)}/matches/${encodeURIComponent(match.external_id)}/plan`;
  const identifiable = players.every((player) => typeof player.id === "string");
  useEffect(() => {
    if (!path) {
      return;
    }
    const abort = new AbortController();
    readJson<{
      availability: Record<string, string>;
      required_player_ids: string[];
      lineup_player_ids: string[];
      error?: string;
    }>(path, abort.signal)
      .then((plan) => {
        if (abort.signal.aborted) {
          return;
        }
        setUnavailable(Object.keys(plan.availability).filter((id) => plan.availability[id] === "unavailable"));
        setRequired(plan.required_player_ids);
        setPreferred(plan.lineup_player_ids);
        setReady(true);
      })
      .catch((error) => {
        if (!abort.signal.aborted) {
          setMessage(error instanceof Error ? error.message : String(error));
        }
      });
    return () => abort.abort();
  }, [path]);

  async function save() {
    if (!path) {
      return;
    }
    setSaving(true);
    setMessage("");
    try {
      const availability = Object.fromEntries(
        players.map((player) => [player.id, unavailable.includes(player.id) ? "unavailable" : "available"]),
      );
      const response = await fetch(path, {
        method: "PUT",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          "X-CSRF-Token": document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content || "",
        },
        body: JSON.stringify({ availability, required_player_ids: required, lineup_player_ids: preferred }),
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "Unable to save plan.");
      }
      setMessage("Match plan saved.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setSaving(false);
    }
  }

  function toggleAvailability(id: PlayerId) {
    setUnavailable((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
    setRequired((current) => current.filter((item) => item !== id));
  }

  function toggleRequired(id: PlayerId) {
    setRequired((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  }

  if (!players.length) {
    return (
      <section className="apa-card">
        <p>
          This team has no synchronized roster. <Link to="/team">View teams</Link>.
        </p>
      </section>
    );
  }
  if (players.length > 8) {
    return (
      <section className="apa-card">
        <p>This roster exceeds the supported eight-player roster size.</p>
      </section>
    );
  }

  if (match && !identifiable) {
    return (
      <section className="apa-card">
        <p>Synchronize your roster to obtain player identifiers before saving match plans.</p>
        <Link to="/team">View teams</Link>
      </section>
    );
  }
  if (match && !ready) {
    return <p role="status">{message || "Loading match plan…"}</p>;
  }
  const playerById = new Map(players.map((player) => [player.id, player]));
  const legal = filterLineups(players, unavailable, required);
  const side = match && [match.home, match.away].find((entry) => entry && entry.external_id !== team.external_id);
  const opponents = ((side && team.opponent_rosters?.[side.external_id]?.players) || [])
    .map(planningPlayer)
    .filter(knownSkill)
    .map((player, id) => ({ ...player, id }));
  const opposingLineups = lineupCombinations(opponents);
  const histories = new Map(
    crossSessionEvidence(teams || [team], players, normalizedHistory).entries.map(({ player, history }) => [
      player.id,
      history?.scores || [],
    ]),
  );
  const cutoff = timestamp(match?.starts_at);
  const asOf = Number.isFinite(cutoff) ? Math.min(cutoff, Date.now()) : Date.now();
  const predictions = new Map(
    players
      .filter(knownSkill)
      .map((player) => [
        player.id,
        new Map(
          opponents.map((other) => [other.id, predictMatchup(player, other, histories.get(player.id), { asOf })]),
        ),
      ]),
  );
  const hasEvidence = [...predictions.values()].some((row) =>
    [...row.values()].some((p) => (p?.scoreDistribution?.sampleSize ?? 0) > 0),
  );
  const candidates: (Lineup | ProjectedLineup<Lineup>)[] = hasEvidence
    ? projectLineups(legal, opposingLineups, predictions, strategy)
    : legal;
  const ranked = candidates.filter(
    (l): l is ProjectedLineup<Lineup> => "projection" in l && l.projection.bestPairing != null,
  );
  const projected = ranked.length > 0;
  const recommended = ranked[0];
  const favored = ranked.filter((l) => l.projection.margin > 1e-9).length;
  const bestAverage = projected ? ranked.reduce((a, b) => (a.projection.margin >= b.projection.margin ? a : b)) : null;
  const pathToVictory = projected
    ? ranked.reduce((a, b) => (a.projection.bestMargin >= b.projection.bestMargin ? a : b))
    : null;
  const strategyLabels: Record<string, string> = {
    margin: "Highest projected margin",
    upside: "Highest winning upside",
    safe: "Lowest downside",
    points: "Highest projected points",
    win: "Highest win probability",
    loss: "Lowest loss probability",
  };
  const signed = (n: number) => (n > 0 ? "+" : "") + n.toFixed(2);
  const selectedRank = candidates.findIndex(
    (lineup) => preferred.length === 5 && lineup.player_ids.every((id) => preferred.includes(id)),
  );
  const matchupSuggestions = players
    .filter((player) => knownSkill(player) && !unavailable.includes(player.id))
    .map((player) => ({
      player,
      options: opponents
        .map((other) => ({ other, p: predictions.get(player.id)?.get(other.id) }))
        .filter(({ p }) => (p?.scoreDistribution?.sampleSize ?? 0) > 0)
        .map((option) => ({ ...option, sameLevel: option.p?.scoreDistribution?.sameLevelSampleSize ?? 0 }))
        .sort(compareMatchups),
    }));
  const available = players.filter((player) => knownSkill(player) && !unavailable.includes(player.id)).length;

  return (
    <>
      <section className="apa-card">
        <h2>Match workflow</h2>
        <div className="apa-workflow-stages" role="group" aria-label="Planning stage">
          {[
            ["prepare", "1. Preparation"],
            ["strategy", "2. Matchup strategy"],
            ...(match && opponents.length > 0 ? [["live", "3. Live match"]] : []),
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={stage === key ? "" : "apa-secondary"}
              aria-pressed={stage === key}
              onClick={() => setStage(key)}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="apa-muted">
          {available} eligible · {candidates.length} legal lineups ·{" "}
          {preferred.length === 5 ? "Lineup selected" : "No lineup selected"}
        </p>
        {match && (
          <button type="button" className="apa-secondary" disabled={saving} onClick={save}>
            Save current plan
          </button>
        )}
        {message && <p role="status">{message}</p>}
      </section>
      <div className="apa-workflow-panel" hidden={stage !== "prepare"}>
        <section className="apa-card apa-lineup-availability">
          <h2>1. Who is available?</h2>
          <div className="apa-lineup-summary">
            <span>
              <strong>{available}</strong> Eligible
            </span>
            <span>
              <strong>{required.length}</strong> Must play
            </span>
            <span>
              <strong>{candidates.length}</strong> Valid lineups
            </span>
          </div>
          <p className="apa-muted">
            Everyone is available by default. Uncheck absent players or mark must-play players. Unrated players count as
            provisional SL3; confirm any existing or league-assigned handicap before play.
          </p>
          <div className="apa-roster-form apa-lineup-availability-grid">
            {players.map((player) => (
              <div
                role="group"
                aria-label={player.name}
                key={player.id}
                className="apa-lineup-player"
                data-unavailable={unavailable.includes(player.id)}
                data-required={required.includes(player.id)}
              >
                <div className="apa-availability-identity">
                  <span
                    className="apa-team-skill"
                    data-level={player.skill_level}
                    aria-label={`Skill level ${skillLabel(player)}`}
                  >
                    {player.skill_level ?? "?"}
                  </span>
                  <div>
                    <strong>{player.name}</strong>
                    {player.provisional_skill && <small>Provisional SL3</small>}
                  </div>
                </div>
                <div className="apa-availability-controls">
                  <label className="apa-confirm">
                    <input
                      type="checkbox"
                      checked={!unavailable.includes(player.id)}
                      onChange={() => {
                        toggleAvailability(player.id);
                        setPreferred([]);
                      }}
                    />{" "}
                    Available
                  </label>
                  <label className="apa-confirm">
                    <input
                      type="checkbox"
                      checked={required.includes(player.id)}
                      disabled={!knownSkill(player) || unavailable.includes(player.id)}
                      onChange={() => {
                        toggleRequired(player.id);
                        setPreferred([]);
                      }}
                    />{" "}
                    Must play
                  </label>
                </div>
              </div>
            ))}
            <div className="apa-roster-actions">
              <button
                type="button"
                className="apa-secondary"
                onClick={() => {
                  setUnavailable([]);
                  setRequired([]);
                  setPreferred([]);
                }}
              >
                Reset availability
              </button>
            </div>
          </div>
        </section>

        <button type="button" onClick={() => setStage("strategy")}>
          Continue to matchup strategy
        </button>
      </div>
      <div className="apa-workflow-panel" hidden={stage !== "strategy"}>
        {bestAverage && pathToVictory && pathToVictory.projection.bestPairing && (
          <section className="apa-card apa-strategy-recommendation">
            <h2>Team outlook</h2>
            <h3 data-tone={favored ? "positive" : "negative"}>
              {favored
                ? "Favorable lineups available"
                : bestAverage.projection.margin < -1e-9
                  ? "Underdog matchup"
                  : "No lineup favored on average"}
            </h3>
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
            <div className="apa-projection-scroll">
              <table className="apa-ranking-table">
                <thead>
                  <tr>
                    <th>Our player</th>
                    <th>Target opponent</th>
                    <th>Projected score</th>
                  </tr>
                </thead>
                <tbody>
                  {pathToVictory.player_ids.map((id, i) => {
                    const p = playerById.get(id);
                    const other = opponents.find((o) => o.id === pathToVictory.projection.bestPairing?.opponentIds[i]);
                    const prediction = other ? predictions.get(id)?.get(other.id) : null;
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
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="apa-muted">
              Best-case expected pairing assumes opponent attendance and cooperation; not a guaranteed result or a win
              probability. Bonus points excluded.
            </p>
            {match && (
              <button type="button" className="apa-secondary" onClick={() => setPreferred(pathToVictory.player_ids)}>
                Select best-case lineup
              </button>
            )}
          </section>
        )}

        {recommended && (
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
              Evidence coverage: {Math.round(recommended.projection.coverage * 100)}% of scenario matchups have
              historical points evidence; {Math.round(recommended.projection.sameLevelCoverage * 100)}% have same-SL
              evidence. Uncovered matchups use the prior. These are coverage rates, not confidence levels. Small
              differences between lineups may not be meaningful.
            </p>
            {match && (
              <div className="apa-strategy-actions">
                <button
                  type="button"
                  aria-pressed={selectedRank === 0}
                  onClick={() => setPreferred(recommended.player_ids)}
                >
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
        )}
        {match && opponents.length > 0 && (
          <section className="apa-card apa-strategy-favorable">
            <h2>Matchup suggestions by player</h2>
            <p className="apa-muted">
              Best estimated opponents for each available player. These are independent options, not a complete pairing
              plan. 50% win probability is neutral.
            </p>
            <div className="apa-player-suggestions">
              {matchupSuggestions.map(({ player, options }) => (
                <article key={player.id} className="apa-player-suggestion">
                  <div className="apa-projection-toolbar">
                    <h3>
                      <span
                        className="apa-team-skill"
                        data-level={player.skill_level}
                        title={String(skillLabel(player))}
                      >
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
        )}
        <section className="apa-card apa-lineup-results" aria-live="polite">
          <div className="apa-projection-toolbar">
            <h2>
              {recommended ? "Compare alternative lineups" : "Available lineups"}{" "}
              <small>{candidates.length} valid</small>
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
                lineup.player_ids.length === preferred.length &&
                lineup.player_ids.every((id) => preferred.includes(id)),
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
              <summary>How projections work</summary>All {opposingLineups.length} legal opposing lineups and their
              pairings are equally weighted. Unknown matchups use a uniform prior over six legal score pairs. Range
              shows extremes of expected score margins, not actual outcome bounds. Same-SL evidence measures the share
              of pairings with at least one valid points result against that opponent skill level. Integer score
              probabilities are convolved assuming independent individual results conditional on each pairing. The
              displayed final score is the mode; margins are expected values. Ties refer to equal points before any
              tiebreak. Bonus points excluded; attendance and captain decisions unknown. Estimates are provisional.
            </details>
          )}
          {!candidates.length ? (
            <p>No legal five-player lineup fits these selections.</p>
          ) : (
            <>
              <div className="apa-projection-scroll">
                <table className="apa-ranking-table">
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
                        const chosen =
                          preferred.length === 5 && lineup.player_ids.every((id) => preferred.includes(id));
                        return (
                          <tr key={lineup.player_ids.join("-")} data-chosen={chosen}>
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
                                <td
                                  data-tone={
                                    lineup.projection.margin > 1e-9
                                      ? "positive"
                                      : lineup.projection.margin < -1e-9
                                        ? "negative"
                                        : "even"
                                  }
                                >
                                  {signed(lineup.projection.margin)}
                                </td>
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
                        );
                      })}
                  </tbody>
                </table>
              </div>
              {candidates.length > 5 && (
                <button
                  type="button"
                  className="apa-secondary apa-ranking-expand"
                  onClick={() => setShowAll((v) => !v)}
                >
                  {showAll ? "Show top 5" : "Show all " + candidates.length + " lineups"}
                </button>
              )}
            </>
          )}
        </section>
        {match && (
          <details className="apa-card apa-strategy-analysis">
            <summary>Detailed matchup analysis</summary>
            {match && (
              <MatchupMatrix
                team={team}
                match={match}
                teams={teams}
                normalizedHistory={normalizedHistory}
                players={players.filter((player) => knownSkill(player) && !unavailable.includes(player.id))}
              />
            )}
          </details>
        )}
        {match && opponents.length > 0 && (
          <button type="button" onClick={() => setStage("live")}>
            Continue to live match
          </button>
        )}
      </div>
      {match && opponents.length > 0 && (
        <div className="apa-workflow-panel" hidden={stage !== "live"}>
          <LiveMatchStrategy
            players={players}
            opponents={opponents}
            unavailable={unavailable}
            required={required}
            predictions={predictions}
          />
        </div>
      )}
    </>
  );
}

export default function LineupsScreen() {
  const [snapshot, setSnapshot] = useState<LeagueSnapshot | null>(null);
  const teams = snapshot?.teams || [];
  const [search, setSearch] = useSearchParams();
  const [defaultTeam, setSelectedId] = useSnapshotTeam(teams);
  const selected = search.has("team") ? teams.find((team) => team.external_id === search.get("team")) : defaultTeam;
  const matches = selected?.schedule?.matches || [];
  const match = search.has("match")
    ? matches.find((item) => item.external_id === search.get("match"))
    : matches
        .filter(
          (item) =>
            item.starts_at &&
            Date.parse(item.starts_at) >= Date.now() &&
            item.status !== "COMPLETED" &&
            item.scored !== true,
        )
        .sort((a, b) => timestamp(a.starts_at) - timestamp(b.starts_at))[0];
  const [error, setError] = useState("");
  const planningClosed =
    selected &&
    (!selected.in_latest_sync ||
      ((selected.schedule?.matches?.length ?? 0) > 0 &&
        selected.schedule?.matches?.every((item) => item.status === "COMPLETED" || item.scored === true)) ||
      (match && (match.status === "COMPLETED" || match.scored === true)));

  useEffect(() => {
    const abort = new AbortController();
    readJson<LeagueSnapshot>("/api/league-snapshot", abort.signal)
      .then((result) => {
        if (!abort.signal.aborted) {
          setSnapshot(result);
        }
      })
      .catch((failure) => {
        if (!abort.signal.aborted) {
          setError(failure.message);
        }
      });
    return () => abort.abort();
  }, []);

  return (
    <>
      <header className="apa-lineup-heading">
        <span className="apa-home-eyebrow">Captain’s room / Match strategy</span>
        <h1>Lineup planner</h1>
        <div className="apa-lineup-rules">
          <span>5 players</span>
          <span>23 skill cap</span>
          <span>2 seniors max</span>
        </div>
        <details className="apa-muted">
          <summary>Planning rules and eligibility</summary>Full open 8-ball matches only. Uses synchronized APA roster
          levels, not live APA data. Confirm current skill levels and official match eligibility before playing.
          Selections are temporary unless saved for a scheduled match.
        </details>
      </header>
      {error && (
        <p className="apa-error" role="alert">
          {error}
        </p>
      )}
      {snapshot === null && !error && <p>Loading your teams…</p>}
      {snapshot && teams.length === 0 && (
        <section className="apa-card">
          <p>No synchronized teams yet.</p>
          <Link to="/team">View teams</Link>
        </section>
      )}

      {selected && (
        <>
          <section className="apa-card apa-lineup-toolbar">
            <TeamSelect
              id="lineup-team"
              teams={teams}
              selectedId={selected.external_id}
              onChange={(id) => {
                setSelectedId(id);
                setSearch({});
              }}
            />
            <p className="apa-muted">
              {selected.in_latest_sync ? "Roster synchronized" : "Previously synchronized team · Last observed"}{" "}
              {new Date(selected.last_seen_at ?? "").toLocaleString()}
            </p>
          </section>
          {planningClosed ? (
            <section className="apa-card">
              <p>
                Lineup planning is unavailable for completed matches or inactive team sessions. Historical results are
                preserved.
              </p>
              <Link to="/matches">View schedule</Link>
            </section>
          ) : search.has("match") && !match ? (
            <p role="alert">
              Scheduled match not found. <Link to="/matches">View schedule</Link>
            </p>
          ) : (
            <>
              {match && (
                <p>
                  Planning week {match.week ?? "unknown"} ·{" "}
                  {match.starts_at ? new Date(match.starts_at).toLocaleString() : "Date unavailable"} ·{" "}
                  <Link to="/matches">Back to schedule</Link>
                </p>
              )}
              <TeamLineups
                key={`${selected.external_id}:${match?.external_id || ""}`}
                team={selected}
                match={match}
                teams={teams}
                normalizedHistory={snapshot?.history_evidence}
              />
              {match ? (
                <details className="apa-card apa-strategy-analysis">
                  <summary>Opponent scouting and historical results</summary>
                  <OpponentComparison
                    team={selected}
                    match={match}
                    teams={teams}
                    normalizedHistory={snapshot?.history_evidence}
                  />
                </details>
              ) : (
                <section className="apa-card apa-scout">
                  <h2>Matchup comparison</h2>
                  <p>
                    No upcoming match synchronized for this team. <Link to="/team">Synchronize teams</Link> or{" "}
                    <Link to="/matches">view schedule</Link>.
                  </p>
                </section>
              )}
            </>
          )}
        </>
      )}
    </>
  );
}
