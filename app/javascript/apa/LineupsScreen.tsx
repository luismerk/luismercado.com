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
import { projectLineups, compareMatchups } from "./lineupProjection";
import { crossSessionEvidence } from "./historyEvidence";
import { predictMatchup } from "./matchupPrediction";
import { filterLineups, lineupCombinations, knownSkill, planningPlayer } from "./lineupCombinations";
import { PlanningWorkflow, AvailabilityPanel } from "./LineupPreparation";
import { TeamProjectionOutlook, RecommendedLineup, MatchupSuggestions } from "./LineupRecommendations";
import { LineupResults } from "./LineupResults";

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
  const plan = useLineupPlan(team, match);
  const { players, identifiable, ready, message, stage, setStage, required, unavailable } = plan;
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
  const projection = lineupPlanningModel({ team, match, teams, normalizedHistory, ...plan });
  const { bestAverage, pathToVictory, recommended, opponents, predictions } = projection;
  return (
    <>
      <PlanningWorkflow {...plan} {...projection} match={match} />
      <div className="apa-workflow-panel" hidden={stage !== "prepare"}>
        <AvailabilityPanel {...plan} {...projection} />

        <button type="button" onClick={() => setStage("strategy")}>
          Continue to matchup strategy
        </button>
      </div>
      <div className="apa-workflow-panel" hidden={stage !== "strategy"}>
        {bestAverage && pathToVictory && pathToVictory.projection.bestPairing && (
          <TeamProjectionOutlook
            {...plan}
            {...projection}
            match={match}
            bestAverage={bestAverage}
            pathToVictory={pathToVictory}
          />
        )}

        {recommended && <RecommendedLineup {...plan} {...projection} match={match} recommended={recommended} />}
        {match && opponents.length > 0 && <MatchupSuggestions {...plan} {...projection} />}
        <LineupResults {...plan} {...projection} match={match} />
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
          {planningClosed && (
            <section className="apa-card">
              <p>
                Lineup planning is unavailable for completed matches or inactive team sessions. Historical results are
                preserved.
              </p>
              <Link to="/matches">View schedule</Link>
            </section>
          )}
          {!planningClosed && search.has("match") && !match && (
            <p role="alert">
              Scheduled match not found. <Link to="/matches">View schedule</Link>
            </p>
          )}
          {!planningClosed && (!search.has("match") || match) && (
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

function useLineupPlan(team: SnapshotTeam, match: ScheduleMatch | undefined) {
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

  return {
    stage,
    setStage,
    unavailable,
    setUnavailable,
    required,
    setRequired,
    players,
    preferred,
    setPreferred,
    message,
    ready,
    saving,
    showAll,
    setShowAll,
    strategy,
    setStrategy,
    identifiable,
    save,
    toggleAvailability,
    toggleRequired,
  };
}

function lineupPlanningModel({
  team,
  match,
  teams,
  normalizedHistory,
  players,
  unavailable,
  required,
  strategy,
  preferred,
}: {
  team: SnapshotTeam;
  match?: ScheduleMatch;
  teams?: readonly SnapshotTeam[];
  normalizedHistory?: EvidenceMap;
} & Pick<ReturnType<typeof useLineupPlan>, "players" | "unavailable" | "required" | "strategy" | "preferred">) {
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

  return {
    playerById,
    opponents,
    opposingLineups,
    predictions,
    candidates,
    projected,
    recommended,
    favored,
    bestAverage,
    pathToVictory,
    strategyLabels,
    signed,
    selectedRank,
    matchupSuggestions,
    available,
  };
}
