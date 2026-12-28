import { api, request } from "./practiceApi";
import { choice, displayName } from "./practicePresentation";
import type { FormEvent } from "react";
import { useInRouterContext } from "react-router-dom";
import { useUrlSelection } from "../pool/useUrlSelection";
import type {
  PracticeListResponse,
  PracticeMetadata,
  PracticePreferenceResponse,
  PracticeSaveResponse,
  PracticeUpdate,
  SavedPracticeMatch,
} from "../types/practice.ts";
import { useEffect, useRef, useState } from "react";
import { SELF, opponentKey, participants, gameOpponent } from "./practiceStatistics";
import { raceFormat } from "./practicePeriods";
import { type PracticeSection } from "./PracticeScreen";

const errorMessage = (error: unknown): string => (error instanceof Error ? error.message : String(error));

export function usePracticeState({
  initialFilters,
  section,
  resumeMatchId,
}: {
  initialFilters: Partial<Record<"from" | "to" | "game" | "player" | "opponent" | "classification" | "format", string>>;
  section: PracticeSection;
  resumeMatchId: string | null;
}) {
  const inRouter = useInRouterContext();
  const [categoryParam, setCategory] = useUrlSelection("category", "overview");
  const category = choice(
    categoryParam,
    ["overview", "performance", "eight", "nine", "opponents", "records", "activity", "timing"] as const,
    "overview",
  );
  const [matches, setMatches] = useState<SavedPracticeMatch[] | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [startingMatch, setStartingMatch] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [filter, setFilter] = useUrlSelection("opponent", "", initialFilters.opponent || "");
  const [classificationFilter, setClassificationFilter] = useUrlSelection(
    "classification",
    "",
    initialFilters.classification || "",
  );
  const [formatFilter, setFormatFilter] = useUrlSelection("format", "", initialFilters.format || "");
  const [discipline, setDiscipline] = useUrlSelection("game", "", initialFilters.game || "");
  const [statPlayer, setStatPlayer] = useUrlSelection(
    "player",
    section === "history" ? "" : SELF,
    initialFilters.player || (section === "history" ? "" : SELF),
  );
  const [selfName, setSelfName] = useState(SELF);
  const [nameSetting, setNameSetting] = useState(SELF);
  const [from, setFrom] = useUrlSelection("from", "", initialFilters.from || "");
  const [to, setTo] = useUrlSelection("to", "", initialFilters.to || "");
  const [reload, setReload] = useState(0);
  const pending = useRef(false);
  const resumePending = useRef(resumeMatchId);
  return {
    setMatches,
    resumePending,
    setSelected,
    setError,
    setSelfName,
    setNameSetting,
    reload,
    matches,
    pending,
    setBusy,
    selected,
    nameSetting,
    setStartingMatch,
    selfName,
    category,
    discipline,
    formatFilter,
    classificationFilter,
    from,
    to,
    filter,
    statPlayer,
    error,
    busy,
    setReload,
    startingMatch,
    setCategory,
    setClassificationFilter,
    setFormatFilter,
    setDiscipline,
    setStatPlayer,
    inRouter,
    setFilter,
    setFrom,
    setTo,
  };
}

export function usePracticeData({
  setMatches,
  resumePending,
  onOpenMatch,
  section,
  setSelected,
  setError,
  setSelfName,
  setNameSetting,
  reload,
  matches,
  resumeMatchId,
}: {
  setMatches: import("react").Dispatch<import("react").SetStateAction<SavedPracticeMatch[] | null>>;
  resumePending: import("react").RefObject<string | null>;
  onOpenMatch: ((id: number) => void) | null;
  section: PracticeSection;
  setSelected: import("react").Dispatch<import("react").SetStateAction<number | null>>;
  setError: import("react").Dispatch<import("react").SetStateAction<string>>;
  setSelfName: import("react").Dispatch<import("react").SetStateAction<string>>;
  setNameSetting: import("react").Dispatch<import("react").SetStateAction<string>>;
  reload: number;
  matches: SavedPracticeMatch[] | null;
  resumeMatchId: string | null;
}) {
  useEffect(() => {
    const abort = new AbortController();
    request<PracticeListResponse>(api, "GET", undefined, abort.signal)
      .then((result) => {
        setMatches(result.matches);
        if (resumePending.current !== null && !onOpenMatch) {
          const match = result.matches.find(
            (item) => String(item.id) === resumePending.current && (section === "history" || !item.finished),
          );
          if (match) {
            setSelected(match.id);
          } else {
            setError(
              section === "history"
                ? "This match is no longer available."
                : "This unfinished match is no longer available.",
            );
          }
          resumePending.current = null;
        }
        setSelfName(result.practice_display_name || SELF);
        setNameSetting(result.practice_display_name || SELF);
      })
      .catch((err) => {
        if (!abort.signal.aborted) {
          setError(errorMessage(err));
        }
      });
    return () => abort.abort();
  }, [reload]);

  useEffect(() => {
    if (!onOpenMatch || matches === null) {
      return;
    }
    if (resumeMatchId === null) {
      setSelected(null);
      return;
    }
    const match = matches.find((item) => String(item.id) === resumeMatchId);
    setSelected(match?.id ?? null);
    if (!match) {
      setError("This match is no longer available.");
    }
  }, [resumeMatchId, matches, onOpenMatch]);
}

export function practiceActions({
  pending,
  setBusy,
  setError,
  setMatches,
  setSelected,
  resumeMatchId,
  onOpenMatch,
  onCloseMatch,
  matches,
  selected,
  nameSetting,
  setSelfName,
  setNameSetting,
  setStartingMatch,
  selfName,
}: {
  pending: import("react").RefObject<boolean>;
  setBusy: import("react").Dispatch<import("react").SetStateAction<boolean>>;
  setError: import("react").Dispatch<import("react").SetStateAction<string>>;
  setMatches: import("react").Dispatch<import("react").SetStateAction<SavedPracticeMatch[] | null>>;
  setSelected: import("react").Dispatch<import("react").SetStateAction<number | null>>;
  resumeMatchId: string | null;
  onOpenMatch: ((id: number) => void) | null;
  onCloseMatch: (() => void) | null;
  matches: SavedPracticeMatch[] | null;
  selected: number | null;
  nameSetting: string;
  setSelfName: import("react").Dispatch<import("react").SetStateAction<string>>;
  setNameSetting: import("react").Dispatch<import("react").SetStateAction<string>>;
  setStartingMatch: import("react").Dispatch<import("react").SetStateAction<boolean>>;
  selfName: string;
}) {
  async function save(path: string, method: "POST" | "PATCH", data: PracticeMetadata | PracticeUpdate) {
    if (pending.current) {
      return false;
    }
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await request<PracticeSaveResponse>(path, method, data);
      setMatches((prev) => {
        const others = (prev || []).filter((item) => item.id !== (result.match?.id ?? result.id));
        return (result.match ? [...others, result.match] : others).sort(
          (a, b) => b.played_on.localeCompare(a.played_on) || b.id - a.id,
        );
      });
      setSelected(result.match?.id ?? null);
      if (result.match && String(result.match.id) !== resumeMatchId) {
        onOpenMatch?.(result.match.id);
      } else if (!result.match) {
        onCloseMatch?.();
      }
      return true;
    } catch (err) {
      setError(errorMessage(err));
      return false;
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  const active = matches?.find((match) => match.id === selected);
  async function saveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) {
      return;
    }
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await request<PracticePreferenceResponse>("/api/practice-preference", "PATCH", {
        practice_display_name: nameSetting,
      });
      setSelfName(result.practice_display_name);
      setNameSetting(result.practice_display_name);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  function closeMatchSetup() {
    setStartingMatch(false);
    setNameSetting(selfName);
    setError("");
  }
  function openSavedMatch(id: number) {
    closeMatchSetup();
    setSelected(id);
    onOpenMatch?.(id);
  }
  return { active, save, saveName, closeMatchSetup, openSavedMatch };
}

export function practiceScope({
  matches,
  selfName,
  category,
  section,
  discipline,
  formatFilter,
  classificationFilter,
  from,
  to,
  filter,
  statPlayer,
}: {
  matches: SavedPracticeMatch[] | null;
  selfName: string;
  category: "overview" | "performance" | "eight" | "nine" | "opponents" | "records" | "activity" | "timing";
  section: PracticeSection;
  discipline: string;
  formatFilter: string;
  classificationFilter: string;
  from: string;
  to: string;
  filter: string;
  statPlayer: string;
}) {
  const names = [
    ...new Map([SELF, ...(matches || []).flatMap(participants)].map((name) => [opponentKey(name), name])).values(),
  ].sort((a, b) => displayName(a, selfName).localeCompare(displayName(b, selfName)));
  const disciplines: Partial<Record<typeof category, string>> = { eight: "eight_ball", nine: "nine_ball" };
  const categoryDiscipline = disciplines[category];
  const effectiveDiscipline = section === "analytics" ? (categoryDiscipline ?? discipline) : discipline;
  const scoped = (matches || []).filter(
    (match) =>
      (!formatFilter || raceFormat(match) === formatFilter) &&
      (!classificationFilter || (match.classification || "practice") === classificationFilter) &&
      (!effectiveDiscipline || match.game_type === effectiveDiscipline),
  );
  const dated = scoped.filter((match) => (!from || match.played_on >= from) && (!to || match.played_on <= to));
  const filtered = dated.filter(
    (match) =>
      !filter ||
      (!statPlayer && participants(match).some((name) => opponentKey(name) === opponentKey(filter))) ||
      match.games.some((game) => {
        const rival = gameOpponent(match, game, statPlayer);
        return rival && opponentKey(rival) === opponentKey(filter);
      }) ||
      (participants(match).some((name) => opponentKey(name) === opponentKey(filter)) &&
        [match.player_name, match.opponent_name].some((name) => opponentKey(name) === opponentKey(statPlayer)) &&
        [match.player_name, match.opponent_name].some((name) => opponentKey(name) === opponentKey(filter))),
  );
  return { names, effectiveDiscipline, dated, scoped, filtered };
}
