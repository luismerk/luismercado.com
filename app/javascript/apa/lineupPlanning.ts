import type { SnapshotTeam, ScheduleMatch, PlayerId } from "../types/apa.ts";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { planningPlayer } from "./lineupCombinations";
import { validLineupStrategy } from "./lineupPlanningModel";
export {
  DEFAULT_LINEUP_STRATEGY,
  strategyLabels,
  validLineupStrategy,
  lineupPlanningModel,
} from "./lineupPlanningModel";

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
  const [search, setSearch] = useSearchParams();
  const strategy = validLineupStrategy(search.get("strategy"));
  const allowConditional = search.get("conditional") === "1";
  const rotationLineupIds = search.getAll("rotationPlayer");
  const clearRotation = () =>
    setSearch(
      (previous) => {
        const next = new URLSearchParams(previous);
        next.delete("rotationPlayer");
        return next;
      },
      { replace: true },
    );
  const setAllowConditional = (value: boolean) =>
    setSearch(
      (previous) => {
        const next = new URLSearchParams(previous);
        if (value) next.set("conditional", "1");
        else next.delete("conditional");
        return next;
      },
      { replace: true },
    );
  const setStrategy = (value: string) =>
    setSearch(
      (previous) => {
        const next = new URLSearchParams(previous);
        next.set("strategy", validLineupStrategy(value));
        return next;
      },
      { replace: true },
    );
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
    allowConditional,
    setAllowConditional,
    rotationLineupIds,
    clearRotation,
    identifiable,
    save,
    toggleAvailability,
    toggleRequired,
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
