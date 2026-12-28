import { displayName } from "./practicePresentation";
import { SELF, opponentKey } from "./practiceStatistics";

type PracticeHistoryFiltersProps = {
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
};

export function PracticeHistoryFilters({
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
}: PracticeHistoryFiltersProps) {
  return (
    <section className="apa-card apa-roster-form apa-practice-filters">
      <h2>Filter history and statistics</h2>
      <MatchCategoryFilters
        classificationFilter={classificationFilter}
        setClassificationFilter={setClassificationFilter}
        formatFilter={formatFilter}
        setFormatFilter={setFormatFilter}
        effectiveDiscipline={effectiveDiscipline}
        section={section}
        category={category}
        setDiscipline={setDiscipline}
      />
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
      <ResetPracticeFilters
        setStatPlayer={setStatPlayer}
        section={section}
        inRouter={inRouter}
        setFilter={setFilter}
        setFrom={setFrom}
        setTo={setTo}
        setDiscipline={setDiscipline}
        setClassificationFilter={setClassificationFilter}
        setFormatFilter={setFormatFilter}
      />
    </section>
  );
}

export function AnalyticsNavigation({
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

function ResetPracticeFilters({
  setStatPlayer,
  section,
  inRouter,
  setFilter,
  setFrom,
  setTo,
  setDiscipline,
  setClassificationFilter,
  setFormatFilter,
}: {
  setStatPlayer: (value: string, related?: Record<string, string>) => void;
  section: "all" | "history" | "analytics";
  inRouter: boolean;
  setFilter: (value: string, related?: Record<string, string>) => void;
  setFrom: (value: string, related?: Record<string, string>) => void;
  setTo: (value: string, related?: Record<string, string>) => void;
  setDiscipline: (value: string, related?: Record<string, string>) => void;
  setClassificationFilter: (value: string, related?: Record<string, string>) => void;
  setFormatFilter: (value: string, related?: Record<string, string>) => void;
}) {
  return (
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
  );
}

function MatchCategoryFilters({
  classificationFilter,
  setClassificationFilter,
  formatFilter,
  setFormatFilter,
  effectiveDiscipline,
  section,
  category,
  setDiscipline,
}: {
  classificationFilter: string;
  setClassificationFilter: (value: string, related?: Record<string, string>) => void;
  formatFilter: string;
  setFormatFilter: (value: string, related?: Record<string, string>) => void;
  effectiveDiscipline: string;
  section: "all" | "history" | "analytics";
  category: "overview" | "performance" | "eight" | "nine" | "opponents" | "records" | "activity" | "timing";
  setDiscipline: (value: string, related?: Record<string, string>) => void;
}) {
  return (
    <>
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
    </>
  );
}
