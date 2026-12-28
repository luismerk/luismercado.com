import { Stats } from "./PracticeStats";
import { api } from "./practiceApi";
import { MatchDetail } from "./MatchDetail";
import { PeriodComparison } from "./PeriodComparison";
import { ActivityCalendar } from "./ActivityCalendar";
import { matchTitle, raceLabel, resultScore } from "./practicePresentation";
import "./practiceEndTurn.css";
import { TurnTiming } from "./TurnTiming";
import type { PracticeFilters } from "../types/practice.ts";
import { practiceUpdate } from "../types/practice.ts";
import { participants } from "./practiceStatistics";
import { usePracticeState, usePracticeData, practiceActions, practiceScope } from "./practiceController";
import { PracticeHistoryFilters, AnalyticsNavigation } from "./PracticeFilters";
import { NewPracticeMatch, PracticeMatchHistory } from "./PracticeMatchSections";

export type PracticeSection = "all" | "play" | "history" | "analytics" | "settings";

type ScreenProps = {
  section?: PracticeSection;
  resumeMatchId?: string | null;
  initialFilters?: PracticeFilters;
  onViewHistory?: ((filters: Record<string, string>) => void) | null;
  onOpenMatch?: ((id: number) => void) | null;
  onCloseMatch?: (() => void) | null;
};

// Select controls emit strings; only accept one of their rendered choices.

export default function PracticeScreen({
  section = "all",
  resumeMatchId = null,
  initialFilters = {},
  onViewHistory = null,
  onOpenMatch = null,
  onCloseMatch = null,
}: ScreenProps) {
  const controller = usePracticeController({ section, resumeMatchId, initialFilters, onOpenMatch, onCloseMatch });
  const { error, busy, setError, setReload, matches, active, names, selfName, save, setSelected } = controller;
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
      {matches == null && !error && <p>Loading practice matches…</p>}
      {matches != null && active && (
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
      )}
      <PracticeSections controller={controller} section={section} onViewHistory={onViewHistory} />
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

function usePracticeController({
  section,
  resumeMatchId,
  initialFilters,
  onOpenMatch,
  onCloseMatch,
}: Required<Omit<ScreenProps, "onViewHistory">>) {
  const state = usePracticeState({ initialFilters, section, resumeMatchId });
  usePracticeData({ ...state, section, resumeMatchId, onOpenMatch });
  const actions = practiceActions({ ...state, resumeMatchId, onOpenMatch, onCloseMatch });
  const scope = practiceScope({ ...state, section });
  return { ...state, ...actions, ...scope };
}
type PracticeController = ReturnType<typeof usePracticeController>;
function PracticeSettings({
  saveName,
  nameSetting,
  setNameSetting,
  busy,
  selfName,
}: Pick<PracticeController, "saveName" | "nameSetting" | "setNameSetting" | "busy" | "selfName">) {
  return (
    <section className="apa-card">
      <h2>Player preferences</h2>
      <form className="apa-roster-form apa-practice-form" onSubmit={saveName}>
        <label>
          My default player name
          <input maxLength={80} required value={nameSetting} onChange={(e) => setNameSetting(e.target.value)} />
        </label>
        <button className="apa-secondary" disabled={busy || !nameSetting.trim() || nameSetting.trim() === selfName}>
          Save default name
        </button>
      </form>
    </section>
  );
}
function PracticePlay({
  controller,
  matches,
  section,
}: {
  controller: PracticeController;
  matches: NonNullable<PracticeController["matches"]>;
  section: "all" | "play";
}) {
  const { startingMatch, busy, selfName, setStartingMatch, openSavedMatch } = controller;
  return (
    <>
      {section === "play" || startingMatch ? (
        <NewPracticeMatch {...controller} section={section} />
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
  );
}
type PracticeAnalyticsProps = {
  controller: PracticeController;
  section: "all" | "history" | "analytics";
  onViewHistory: ScreenProps["onViewHistory"];
};

function PracticeAnalytics({ controller, section, onViewHistory }: PracticeAnalyticsProps) {
  const {
    category,
    setCategory,
    classificationFilter,
    formatFilter,
    effectiveDiscipline,
    statPlayer,
    inRouter,
    selfName,
    filter,
    from,
    to,
    setFrom,
    setTo,
    dated,
    scoped,
    openSavedMatch,
    busy,
    filtered,
  } = controller;
  return (
    <>
      {section === "analytics" && <AnalyticsNavigation category={category} setCategory={setCategory} />}
      <PracticeHistoryFilters {...controller} section={section} />
      {section !== "history" && (
        <>
          <PracticeActivitySection
            section={section}
            category={category}
            dated={dated}
            statPlayer={statPlayer}
            filter={filter}
            from={from}
            to={to}
            setFrom={setFrom}
            inRouter={inRouter}
            setTo={setTo}
            onViewHistory={onViewHistory}
            effectiveDiscipline={effectiveDiscipline}
            classificationFilter={classificationFilter}
            formatFilter={formatFilter}
          />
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
  );
}

function PracticeActivitySection({
  section,
  category,
  dated,
  statPlayer,
  filter,
  from,
  to,
  setFrom,
  inRouter,
  setTo,
  onViewHistory,
  effectiveDiscipline,
  classificationFilter,
  formatFilter,
}: {
  section: "all" | "analytics";
  category: "overview" | "performance" | "eight" | "nine" | "opponents" | "records" | "activity" | "timing";
  dated: import("../types/practice.ts").SavedPracticeMatch[];
  statPlayer: string;
  filter: string;
  from: string;
  to: string;
  setFrom: (value: string, related?: Record<string, string>) => void;
  inRouter: boolean;
  setTo: (value: string, related?: Record<string, string>) => void;
  onViewHistory: ((filters: Record<string, string>) => void) | null | undefined;
  effectiveDiscipline: string;
  classificationFilter: string;
  formatFilter: string;
}) {
  return (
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
    </>
  );
}

function PracticeSections({
  controller,
  section,
  onViewHistory,
}: {
  controller: ReturnType<typeof usePracticeController>;
  section: NonNullable<ScreenProps["section"]>;
  onViewHistory: ScreenProps["onViewHistory"];
}) {
  const { matches, active } = controller;
  return (
    <>
      {matches != null && !active && (
        <>
          {section === "settings" && <PracticeSettings {...controller} />}
          {(section === "all" || section === "play") && (
            <PracticePlay controller={controller} matches={matches} section={section} />
          )}
          {section !== "play" && section !== "settings" && (
            <PracticeAnalytics controller={controller} section={section} onViewHistory={onViewHistory} />
          )}
        </>
      )}
    </>
  );
}
