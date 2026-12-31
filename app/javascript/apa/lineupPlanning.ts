import type { SnapshotTeam, ScheduleMatch, EvidenceMap, PlayerId } from "../types/apa.ts";
import type { Lineup } from "./lineupCombinations.ts";
import type { ProjectedLineup } from "./lineupProjection.ts";
import { useEffect, useState } from "react";
import { projectLineups, compareMatchups, rankOptimalLineups } from "./lineupProjection";
import { lineupMatchupPredictor } from "./lineupMatchupPredictions";
import { filterLineups, lineupCombinations, knownSkill, planningPlayer } from "./lineupCombinations";

export async function readJson<T extends { error?: string }>(path: string, signal: AbortSignal): Promise<T> {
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

export function useLineupPlan(team: SnapshotTeam, match: ScheduleMatch | undefined) {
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
      await persistLineupPlan({ path, players, unavailable, required, preferred });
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

export function lineupPlanningModel({
  team,
  match,
  teams,
  normalizedHistory,
  players,
  unavailable,
  required,
  strategy,
  preferred,
  recommendationMode = "aggregate",
}: {
  team: SnapshotTeam;
  match?: ScheduleMatch;
  teams?: readonly SnapshotTeam[];
  normalizedHistory?: EvidenceMap;
  recommendationMode?: "aggregate" | "pairing";
} & Pick<ReturnType<typeof useLineupPlan>, "players" | "unavailable" | "required" | "strategy" | "preferred">) {
  const playerById = new Map(players.map((player) => [player.id, player]));
  const legal = filterLineups(players, unavailable, required);
  const side = match && [match.home, match.away].find((entry) => entry && entry.external_id !== team.external_id);
  const opponents = ((side && team.opponent_rosters?.[side.external_id]?.players) || [])
    .map(planningPlayer)
    .filter(knownSkill)
    .map((player, id) => ({ ...player, id }));
  const opposingLineups = lineupCombinations(opponents);
  const predict = lineupMatchupPredictor({
    teams: teams || [team],
    players,
    opponents,
    normalizedHistory,
    match,
  });
  const predictions = new Map(
    players
      .filter(knownSkill)
      .map((player) => [player.id, new Map(opponents.map((other) => [other.id, predict(player, other)]))]),
  );
  const hasEvidence = [...predictions.values()].some((row) =>
    [...row.values()].some((p) => (p?.scoreDistribution?.sampleSize ?? 0) > 0),
  );
  const candidates: (Lineup | ProjectedLineup<Lineup>)[] = hasEvidence
    ? projectLineups(legal, opposingLineups, predictions, strategy)
    : legal;
  const projectedCandidates = candidates.filter(
    (l): l is ProjectedLineup<Lineup> => "projection" in l && l.projection.bestPairing != null,
  );
  const ranked =
    recommendationMode === "pairing" ? rankOptimalLineups(projectedCandidates, strategy) : projectedCandidates;
  const orderedCandidates = recommendationMode === "pairing" && ranked.length ? ranked : candidates;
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
  const selectedRank = orderedCandidates.findIndex(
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
    candidates: orderedCandidates,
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

async function persistLineupPlan({
  path,
  players,
  unavailable,
  required,
  preferred,
}: {
  path: string;
  players: { id: PlayerId }[];
  unavailable: PlayerId[];
  required: PlayerId[];
  preferred: PlayerId[];
}) {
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
}
