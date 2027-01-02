import type { LeagueSnapshot, SnapshotTeam, ScheduleMatch, EvidenceMap } from "../types/apa.ts";
import { timestamp } from "../types/apa.ts";
import { isByeMatch } from "./byeMatch";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import "./compactProjections.css";
import LiveMatchStrategy from "./LiveMatchStrategy.tsx";
import MatchupMatrix from "./MatchupMatrix";
import OpponentComparison from "./OpponentComparison";
import TeamSelect from "./TeamSelect";
import { useSnapshotTeam } from "./useSnapshotTeam";
import { knownSkill } from "./lineupCombinations";
import { PlanningWorkflow, AvailabilityPanel } from "./LineupPreparation";
import { TeamProjectionOutlook, RecommendedLineup, MatchupSuggestions } from "./LineupRecommendations";
import { LineupResults } from "./LineupResults";
import { StrategyStability } from "./StrategyStability";
import { filterLineups } from "./lineupCombinations";
import { readJson, useLineupPlan, lineupPlanningModel } from "./lineupPlanning";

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
  const { opponents, predictions } = projection;
  return (
    <>
      <PlanningWorkflow {...plan} {...projection} match={match} />
      <div className="apa-workflow-panel" hidden={stage !== "prepare"}>
        <AvailabilityPanel {...plan} {...projection} />

        <button type="button" onClick={() => setStage("strategy")}>
          Continue to matchup strategy
        </button>
      </div>
      <StrategyWorkflow
        plan={plan}
        projection={projection}
        team={team}
        match={match}
        teams={teams}
        normalizedHistory={normalizedHistory}
      />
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
  const { match, planningClosed } = selectedMatchPlan(selected, search);
  const [error, setError] = useState("");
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
        <SelectedTeamPlanner
          teams={teams}
          selected={selected}
          setSelectedId={setSelectedId}
          setSearch={setSearch}
          planningClosed={planningClosed}
          search={search}
          match={match}
          snapshot={snapshot}
        />
      )}
    </>
  );
}

function StrategyWorkflow({
  plan,
  projection,
  team,
  match,
  teams,
  normalizedHistory,
}: {
  plan: ReturnType<typeof useLineupPlan>;
  projection: ReturnType<typeof lineupPlanningModel>;
  team: SnapshotTeam;
  match?: ScheduleMatch;
  teams?: readonly SnapshotTeam[];
  normalizedHistory?: EvidenceMap;
}) {
  const { stage, players, unavailable, setStage, allowConditional, setAllowConditional } = plan;
  const { bestAverage, pathToVictory, recommended, opponents } = projection;
  return (
    <div className="apa-workflow-panel" hidden={stage !== "strategy"}>
      {plan.rotationLineupIds.length > 0 && (
        <section className="apa-card">
          <p>
            {projection.rotationApplied
              ? "Season rotation recommendation: this roster was selected to balance session appearances."
              : "Rotation roster is no longer an eligible recommendation. Showing the best available lineup."}
          </p>
          <button type="button" className="apa-secondary" onClick={plan.clearRotation}>
            Show best standalone lineup
          </button>
        </section>
      )}

      {match && (
        <section className="apa-card">
          <label className="apa-live-select">
            <input
              type="checkbox"
              checked={allowConditional}
              onChange={(event) => setAllowConditional(event.target.checked)}
            />
            Allow less-supported lineups
          </label>
          <p className="apa-muted">
            {allowConditional
              ? "Conditional forecast: opponent-only history may be used. Unranked players are assumed SL3."
              : "Unranked players are assumed SL3. Supported lineups are ranked by the selected strategy."}
          </p>
          {projection.blockedByEvidence && (
            <p role="status">
              No supported recommendation under these settings. Enable conditional scenarios to explore less-supported
              lineups.
            </p>
          )}
        </section>
      )}
      {bestAverage && pathToVictory && pathToVictory.projection.bestPairing && (
        <TeamProjectionOutlook
          {...plan}
          {...projection}
          match={match}
          bestAverage={bestAverage}
          pathToVictory={pathToVictory}
        />
      )}

      {recommended && (
        <StrategyStability
          key={JSON.stringify([plan.strategy, allowConditional, unavailable, plan.required, match?.external_id])}
          inputs={{
            lineups: filterLineups(players, unavailable, plan.required),
            opponentLineups: projection.opposingLineups,
            predictions: projection.predictions,
            strategy: plan.strategy,
            weighting: projection.opponentWeights,
            allowConditional,
          }}
          playerById={projection.playerById}
        />
      )}
      {recommended && <RecommendedLineup {...plan} {...projection} match={match} recommended={recommended} />}
      {match && opponents.length > 0 && <MatchupSuggestions {...plan} {...projection} />}
      <LineupResults {...plan} {...projection} match={match} />
      {match && (
        <details className="apa-card apa-strategy-analysis">
          <summary>Detailed matchup analysis</summary>
          <MatchupMatrix
            team={team}
            match={match}
            teams={teams}
            normalizedHistory={normalizedHistory}
            players={players.filter((player) => knownSkill(player) && !unavailable.includes(player.id))}
          />
        </details>
      )}
      {match && opponents.length > 0 && (
        <button type="button" onClick={() => setStage("live")}>
          Continue to live match
        </button>
      )}
    </div>
  );
}

function SelectedTeamPlanner({
  teams,
  selected,
  setSelectedId,
  setSearch,
  planningClosed,
  search,
  match,
  snapshot,
}: {
  teams: SnapshotTeam[];
  selected: SnapshotTeam;
  setSelectedId: (next: string) => void;
  setSearch: import("react-router").SetURLSearchParams;
  planningClosed: boolean | undefined;
  search: URLSearchParams;
  match: ScheduleMatch | undefined;
  snapshot: LeagueSnapshot | null;
}) {
  return (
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
        <MatchPlannerContent match={match} selected={selected} teams={teams} snapshot={snapshot} />
      )}
    </>
  );
}

function selectedMatchPlan(selected: SnapshotTeam | undefined, search: URLSearchParams) {
  const matches = selected?.schedule?.matches || [];
  const match = search.has("match")
    ? matches.find((item) => item.external_id === search.get("match"))
    : matches
        .filter(
          (item) =>
            !isByeMatch(item) &&
            item.starts_at &&
            Date.parse(item.starts_at) >= Date.now() &&
            item.status !== "COMPLETED" &&
            item.scored !== true,
        )
        .sort((a, b) => timestamp(a.starts_at) - timestamp(b.starts_at))[0];
  const planningClosed = match && isByeMatch(match) ? false : isPlanningClosed(selected, match);
  return { match, planningClosed };
}

function isPlanningClosed(selected: SnapshotTeam | undefined, match: ScheduleMatch | undefined) {
  return (
    selected &&
    (!selected.in_latest_sync ||
      ((selected.schedule?.matches?.length ?? 0) > 0 &&
        selected.schedule?.matches?.every((item) => item.status === "COMPLETED" || item.scored === true)) ||
      (match && (match.status === "COMPLETED" || match.scored === true)))
  );
}

function MatchPlannerContent({
  match,
  selected,
  teams,
  snapshot,
}: {
  match: ScheduleMatch | undefined;
  selected: SnapshotTeam;
  teams: SnapshotTeam[];
  snapshot: LeagueSnapshot | null;
}) {
  if (match && isByeMatch(match)) {
    return (
      <section className="apa-card">
        <h2>Bye week — no match to plan</h2>
        <p>No opposing team is scheduled for this week.</p>
        <Link to="/matches">View schedule</Link>
      </section>
    );
  }
  return (
    <>
      <>
        {match && (
          <p>
            Planning week {match.week ?? "unknown"} ·{" "}
            {match.starts_at ? new Date(match.starts_at).toLocaleString() : "Date unavailable"} ·{" "}
            <Link to="/matches">Back to schedule</Link>
          </p>
        )}
      </>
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
  );
}
