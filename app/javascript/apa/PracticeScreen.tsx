import { Stats } from "./PracticeStats";
import { api, request } from "./practiceApi";
import { MatchDetail } from "./MatchDetail";
import { MatchForm } from "./MatchForm";
import { PeriodComparison } from "./PeriodComparison";
import { ActivityCalendar } from "./ActivityCalendar";
import { choice, displayName, matchTitle, raceLabel, resultScore, titleFor } from "./practicePresentation";
import { GameBallIcon } from "./GameBallIcon";
import type { FormEvent } from "react";
import "./practiceEndTurn.css";
import { useInRouterContext } from "react-router-dom";
import { useUrlSelection } from "../pool/useUrlSelection";
import { TurnTiming } from "./TurnTiming";
import type {
  PracticeFilters,
  PracticeListResponse,
  PracticeMetadata,
  PracticePreferenceResponse,
  PracticeSaveResponse,
  PracticeUpdate,
  SavedPracticeMatch,
} from "../types/practice.ts";
import { practiceUpdate } from "../types/practice.ts";
import { useEffect, useRef, useState } from "react";
import { historyMatchesPlayer, SELF, opponentKey, participants, gameOpponent } from "./practiceStatistics";

import { raceFormat } from "./practicePeriods";

type PracticeSection = "all" | "play" | "history" | "analytics" | "settings";

type ScreenProps = {
  section?: PracticeSection;
  resumeMatchId?: string | null;
  initialFilters?: PracticeFilters;
  onViewHistory?: ((filters: Record<string, string>) => void) | null;
  onOpenMatch?: ((id: number) => void) | null;
  onCloseMatch?: (() => void) | null;
};

// Select controls emit strings; only accept one of their rendered choices.

const errorMessage = (error: unknown): string => (error instanceof Error ? error.message : String(error));

export default function PracticeScreen({
  section = "all",
  resumeMatchId = null,
  initialFilters = {},
  onViewHistory = null,
  onOpenMatch = null,
  onCloseMatch = null,
}: ScreenProps) {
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
  return (
    <>
      <h1>
        {
          { all: "Practice Tracker", play: "Play", history: "History", analytics: "Analytics", settings: "Settings" }[
            section
          ]
        }
      </h1>
      <p className="apa-muted">Your 8-ball and 9-ball practice, separate from league results.</p>
      {error && (
        <div role="alert" className="apa-card apa-error">
          {error}
          <div className="apa-roster-actions">
            <button
              className="apa-secondary"
              disabled={busy}
              onClick={() => {
                setError("");
                setReload((n) => n + 1);
              }}
            >
              Reload saved data
            </button>
          </div>
        </div>
      )}
      {matches == null ? (
        !error && <p>Loading practice matches…</p>
      ) : active ? (
        <MatchDetail
          key={active.id}
          match={active}
          names={names}
          selfName={selfName}
          busy={busy}
          mutate={(match, ...args) => save(api + "/" + match.id, "PATCH", practiceUpdate(match.revision, ...args))}
          onBack={() => {
            setSelected(null);
            setError("");
            onCloseMatch?.();
          }}
        />
      ) : (
        <>
          {section === "settings" && (
            <section className="apa-card">
              <h2>Player preferences</h2>
              <form className="apa-roster-form apa-practice-form" onSubmit={saveName}>
                <label>
                  My default player name
                  <input maxLength={80} required value={nameSetting} onChange={(e) => setNameSetting(e.target.value)} />
                </label>
                <button
                  className="apa-secondary"
                  disabled={busy || !nameSetting.trim() || nameSetting.trim() === selfName}
                >
                  Save default name
                </button>
              </form>
            </section>
          )}
          {(section === "all" || section === "play") && (
            <>
              {section === "play" || startingMatch ? (
                <NewPracticeMatch
                  saveName={saveName}
                  nameSetting={nameSetting}
                  setNameSetting={setNameSetting}
                  busy={busy}
                  selfName={selfName}
                  names={names}
                  section={section}
                  closeMatchSetup={closeMatchSetup}
                  save={save}
                />
              ) : (
                <div className="apa-roster-actions">
                  <button type="button" disabled={busy} onClick={() => setStartingMatch(true)}>
                    Start match
                  </button>
                </div>
              )}
              {matches.some((match) => !match.finished) && (
                <section className="apa-card">
                  <h2>Resume match</h2>
                  {matches
                    .filter((match) => !match.finished)
                    .map((match) => (
                      <div className="apa-practice-history" key={match.id}>
                        <span>
                          {matchTitle(match, selfName)} ·{" "}
                          {match.mixed_players || participants(match).length > 2
                            ? match.games.length + " games"
                            : resultScore(match)}
                          <small>
                            {match.played_on} · {raceLabel(match)}
                          </small>
                        </span>
                        <button disabled={busy} onClick={() => openSavedMatch(match.id)}>
                          Resume
                        </button>
                      </div>
                    ))}
                </section>
              )}
            </>
          )}
          {section !== "play" && section !== "settings" && (
            <>
              {section === "analytics" && <AnalyticsNavigation category={category} setCategory={setCategory} />}
              <PracticeHistoryFilters
                classificationFilter={classificationFilter}
                setClassificationFilter={setClassificationFilter}
                formatFilter={formatFilter}
                setFormatFilter={setFormatFilter}
                effectiveDiscipline={effectiveDiscipline}
                section={section}
                category={category}
                setDiscipline={setDiscipline}
                statPlayer={statPlayer}
                setStatPlayer={setStatPlayer}
                inRouter={inRouter}
                setFilter={setFilter}
                names={names}
                selfName={selfName}
                filter={filter}
                from={from}
                to={to}
                setFrom={setFrom}
                setTo={setTo}
              />
              {section !== "history" && (
                <>
                  {(section !== "analytics" || category === "activity") && (
                    <ActivityCalendar
                      matches={dated}
                      statPlayer={statPlayer}
                      filter={filter}
                      from={from}
                      to={to}
                      onSelect={(start, end) => {
                        setFrom(start, { to: end });
                        if (!inRouter) {
                          setTo(end);
                        }
                      }}
                    />
                  )}
                  {section === "analytics" && category === "activity" && onViewHistory && (
                    <div className="apa-roster-actions">
                      <button
                        className="apa-secondary"
                        onClick={() =>
                          onViewHistory({
                            from,
                            to,
                            game: effectiveDiscipline,
                            player: statPlayer,
                            opponent: filter,
                            classification: classificationFilter,
                            format: formatFilter,
                          })
                        }
                      >
                        View matching history
                      </button>
                    </div>
                  )}
                  {section === "analytics" && category === "overview" && (
                    <PeriodComparison matches={scoped} player={statPlayer} opponent={filter} from={from} to={to} />
                  )}
                  {section === "analytics" && category === "timing" && (
                    <TurnTiming matches={dated} player={statPlayer} opponent={filter} />
                  )}
                  {(section !== "analytics" || (category !== "activity" && category !== "timing")) && (
                    <Stats
                      matches={dated}
                      statPlayer={statPlayer}
                      filter={filter}
                      selfName={selfName}
                      onOpenMatch={openSavedMatch}
                      busy={busy}
                      category={section === "analytics" ? category : "all"}
                    />
                  )}
                </>
              )}
              {section !== "analytics" && (
                <PracticeMatchHistory
                  section={section}
                  statPlayer={statPlayer}
                  filtered={filtered}
                  selfName={selfName}
                  busy={busy}
                  openSavedMatch={openSavedMatch}
                />
              )}
            </>
          )}
        </>
      )}
      <p className="apa-muted" role="status">
        {busy ? "Saving…" : ""}
      </p>
    </>
  );
}

export { GameBallIcon } from "./GameBallIcon";

export { RollingTrends } from "./RollingTrends";

export { ConsistencyDetails } from "./ConsistencyDetails";

export { BreakDetails } from "./BreakDetails";

export { MatchForm } from "./MatchForm";

export { MatchDetail } from "./MatchDetail";

function NewPracticeMatch({
  saveName,
  nameSetting,
  setNameSetting,
  busy,
  selfName,
  names,
  section,
  closeMatchSetup,
  save,
}: {
  saveName: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  nameSetting: string;
  setNameSetting: import("react").Dispatch<import("react").SetStateAction<string>>;
  busy: boolean;
  selfName: string;
  names: string[];
  section: "all" | "play";
  closeMatchSetup: () => void;
  save: (path: string, method: "POST" | "PATCH", data: PracticeMetadata | PracticeUpdate) => Promise<boolean>;
}) {
  return (
    <section className="apa-card apa-new-practice-match">
      <h2>New practice match</h2>
      <form className="apa-roster-form apa-practice-form" onSubmit={saveName}>
        <label>
          My default player name
          <input maxLength={80} required value={nameSetting} onChange={(e) => setNameSetting(e.target.value)} />
        </label>
        <button className="apa-secondary" disabled={busy || !nameSetting.trim() || nameSetting.trim() === selfName}>
          Save default name
        </button>
      </form>
      <MatchForm
        key={selfName}
        names={names}
        selfName={selfName}
        busy={busy}
        onCancel={section === "play" ? undefined : closeMatchSetup}
        onSave={async (data) => {
          if (await save(api, "POST", data)) {
            closeMatchSetup();
          }
        }}
      />
    </section>
  );
}

function AnalyticsNavigation({
  category,
  setCategory,
}: {
  category: "overview" | "performance" | "eight" | "nine" | "opponents" | "records" | "activity" | "timing";
  setCategory: (value: string, related?: Record<string, string>) => void;
}) {
  return (
    <nav className="apa-nav" aria-label="Analytics categories">
      {(
        [
          ["overview", "Overview"],
          ["performance", "Performance"],
          ["eight", "8-ball"],
          ["nine", "9-ball"],
          ["opponents", "Opponents"],
          ["records", "Records"],
          ["activity", "Activity"],
          ["timing", "Turn Timing"],
        ] as const
      ).map(([key, label]) => (
        <button
          key={key}
          type="button"
          className="apa-secondary"
          aria-pressed={category === key}
          onClick={() => setCategory(key)}
        >
          {label}
        </button>
      ))}
    </nav>
  );
}

function PracticeHistoryFilters({
  classificationFilter,
  setClassificationFilter,
  formatFilter,
  setFormatFilter,
  effectiveDiscipline,
  section,
  category,
  setDiscipline,
  statPlayer,
  setStatPlayer,
  inRouter,
  setFilter,
  names,
  selfName,
  filter,
  from,
  to,
  setFrom,
  setTo,
}: {
  classificationFilter: string;
  setClassificationFilter: (value: string, related?: Record<string, string>) => void;
  formatFilter: string;
  setFormatFilter: (value: string, related?: Record<string, string>) => void;
  effectiveDiscipline: string;
  section: "all" | "history" | "analytics";
  category: "overview" | "performance" | "eight" | "nine" | "opponents" | "records" | "activity" | "timing";
  setDiscipline: (value: string, related?: Record<string, string>) => void;
  statPlayer: string;
  setStatPlayer: (value: string, related?: Record<string, string>) => void;
  inRouter: boolean;
  setFilter: (value: string, related?: Record<string, string>) => void;
  names: string[];
  selfName: string;
  filter: string;
  from: string;
  to: string;
  setFrom: (value: string, related?: Record<string, string>) => void;
  setTo: (value: string, related?: Record<string, string>) => void;
}) {
  return (
    <section className="apa-card apa-roster-form apa-practice-filters">
      <h2>Filter history and statistics</h2>
      <label>
        Classification
        <select value={classificationFilter} onChange={(e) => setClassificationFilter(e.target.value)}>
          <option value="">All matches</option>
          <option value="practice">Practice</option>
          <option value="competitive">Competitive</option>
        </select>
      </label>
      <label>
        Race format
        <select value={formatFilter} onChange={(e) => setFormatFilter(e.target.value)}>
          <option value="">All formats</option>
          <option value="open">Open-ended</option>
          <option value="even">Even race</option>
          <option value="handicap">Handicapped race</option>
        </select>
      </label>
      <label>
        Game
        <select
          value={effectiveDiscipline}
          disabled={section === "analytics" && ["eight", "nine"].includes(category)}
          onChange={(e) => setDiscipline(e.target.value)}
        >
          <option value="">Both games</option>
          <option value="eight_ball">8-ball</option>
          <option value="nine_ball">9-ball</option>
        </select>
      </label>
      <label>
        {section === "history" ? "Player" : "Statistics for"}
        <select
          value={statPlayer}
          onChange={(e) => {
            setStatPlayer(e.target.value, { opponent: "" });
            if (!inRouter) {
              setFilter("");
            }
          }}
        >
          {section === "history" && <option value="">All players</option>}
          {names.map((name) => (
            <option key={name} value={name}>
              {displayName(name, selfName)}
            </option>
          ))}
        </select>
      </label>
      <label>
        Against
        <select value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="">All opponents</option>
          {names
            .filter((name) => opponentKey(name) !== opponentKey(statPlayer))
            .map((name) => (
              <option key={name} value={name}>
                {displayName(name, selfName)}
              </option>
            ))}
        </select>
      </label>
      <div className="apa-history-fields">
        <label>
          From
          <input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label>
          Through
          <input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
        </label>
      </div>
      <button
        className="apa-secondary"
        onClick={() => {
          setStatPlayer(section === "history" ? "" : SELF, {
            opponent: "",
            from: "",
            to: "",
            game: "",
            classification: "",
            format: "",
          });
          if (!inRouter) {
            setFilter("");
            setFrom("");
            setTo("");
            setDiscipline("");
            setClassificationFilter("");
            setFormatFilter("");
          }
        }}
      >
        Clear filters
      </button>
    </section>
  );
}

function PracticeMatchHistory({
  section,
  statPlayer,
  filtered,
  selfName,
  busy,
  openSavedMatch,
}: {
  section: "all" | "history";
  statPlayer: string;
  filtered: SavedPracticeMatch[];
  selfName: string;
  busy: boolean;
  openSavedMatch: (id: number) => void;
}) {
  return (
    <section className="apa-card">
      <h2>Match history</h2>
      {!(
        section === "history" && statPlayer
          ? filtered.filter((match) => historyMatchesPlayer(match, statPlayer))
          : filtered
      ).length && <p className="apa-muted">No matching practice records yet.</p>}
      {(section === "history" && statPlayer
        ? filtered.filter((match) => historyMatchesPlayer(match, statPlayer))
        : filtered
      ).map((match) => (
        <div className="apa-practice-history" key={match.id}>
          <span className="apa-history-match-label">
            <GameBallIcon gameType={match.game_type} />
            <span>
              {matchTitle(match, selfName)} ·{" "}
              {match.mixed_players || participants(match).length > 2
                ? match.games.length + " games"
                : resultScore(match)}
              <small>
                {match.played_on} · {raceLabel(match)} · {titleFor(match, selfName)}
              </small>
            </span>
          </span>
          <button className="apa-secondary" disabled={busy} onClick={() => openSavedMatch(match.id)}>
            View
          </button>
        </div>
      ))}
    </section>
  );
}
