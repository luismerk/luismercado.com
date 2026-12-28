import { useState } from "react";
import type { PracticeMatch } from "../types/practice";
import { activityDays, activityMonths } from "./practiceActivity";
import { localDate, choice, number } from "./practicePresentation";
type ActivityProps = {
  matches: PracticeMatch[];
  statPlayer: string;
  filter: string;
  from: string;
  to: string;
  onSelect: (from: string, to: string) => void;
};

export function ActivityCalendar({ matches, statPlayer, filter, from, to, onSelect }: ActivityProps) {
  const end = to || localDate();
  const beginning = new Date(end + "T00:00:00Z");
  beginning.setUTCDate(beginning.getUTCDate() - 181);
  const earliest = beginning.toISOString().slice(0, 10);
  const start = from && from > earliest ? from : earliest;
  const days = activityDays(matches, statPlayer, filter, { start, end });
  const [metric, setMetric] = useState<"racks" | "matches">("racks");
  const [selected, setSelected] = useState("");
  const day = days.find((item) => item.date === selected);
  const months = activityMonths(days).filter((month) => month.matches > 0);
  const max = Math.max(1, ...days.map((item) => item[metric]));
  return (
    <section className="apa-card">
      <h2>Practice activity</h2>
      <p className="apa-muted">
        {start} through {end} · up to 26 weeks · {days.filter((item) => item.racks).length} active days
      </p>
      <label>
        Activity metric{" "}
        <select value={metric} onChange={(e) => setMetric(choice(e.target.value, ["racks", "matches"], metric))}>
          <option value="racks">Racks played</option>
          <option value="matches">Sessions with recorded racks</option>
        </select>
      </label>
      <ActivityHeatmap days={days} metric={metric} max={max} selected={selected} setSelected={setSelected} />
      <p className="apa-muted">
        Sunday to Saturday, top to bottom. Darker cells indicate more activity. Select a day for details.
      </p>
      {day && (
        <div>
          <p>
            {day.date}: {day.racks} racks · {day.matches} sessions · {day.wins} wins
          </p>
          <button type="button" className="apa-secondary" onClick={() => onSelect(day.date, day.date)}>
            Filter history to this day
          </button>
        </div>
      )}
      <h3>Monthly activity</h3>
      <p className="apa-muted">
        Only months with recorded activity in the visible calendar range are shown, including partial months.
      </p>
      {months.length === 0 ? (
        <p className="apa-muted">No recorded activity in this date range.</p>
      ) : (
        <MonthlyActivityTable months={months} onSelect={onSelect} />
      )}
    </section>
  );
}

function ActivityHeatmap({
  days,
  metric,
  max,
  selected,
  setSelected,
}: {
  days: { racks: number; matches: number; wins: number; date: string; weekday: number }[];
  metric: "racks" | "matches";
  max: number;
  selected: string;
  setSelected: import("react").Dispatch<import("react").SetStateAction<string>>;
}) {
  return (
    <div style={{ overflowX: "auto", padding: "8px 0" }}>
      <div
        style={{
          display: "grid",
          gridTemplateRows: "repeat(7, 18px)",
          gridAutoFlow: "column",
          gridAutoColumns: "18px",
          gap: "3px",
          width: "max-content",
        }}
      >
        {Array.from({ length: days[0]?.weekday || 0 }, (_, i) => (
          <span key={"blank-" + i} />
        ))}
        {days.map((item) => {
          const label = item.date + ": " + item[metric] + " " + metric;
          const intensity = 25 + (75 * item[metric]) / max;
          const background = item[metric]
            ? "color-mix(in srgb, #16834b " + intensity + "%, transparent)"
            : "transparent";
          return (
            <button
              type="button"
              key={item.date}
              title={label}
              aria-label={label}
              aria-pressed={selected === item.date}
              onClick={() => setSelected(item.date)}
              style={{
                padding: 0,
                minWidth: 0,
                minHeight: 0,
                borderRadius: 3,
                border: selected === item.date ? "2px solid currentColor" : "1px solid currentColor",
                background,
              }}
            />
          );
        })}
      </div>
    </div>
  );
}

function MonthlyActivityTable({
  months,
  onSelect,
}: {
  months: {
    winRate: number | null;
    racksPerActiveDay: number | null;
    month: string;
    from: string;
    to: string;
    days: number;
    activeDays: number;
    racks: number;
    matches: number;
    wins: number;
  }[];
  onSelect: (from: string, to: string) => void;
}) {
  return (
    <div className="apa-stat-table-wrap" tabIndex={0} aria-label="Monthly activity">
      <table className="apa-stat-table">
        <thead>
          <tr>
            {["Month", "Active days", "Sessions", "Racks", "Win rate", "Racks/active day", "History"].map((label) => (
              <th key={label} scope="col">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {months
            .slice()
            .reverse()
            .map((row) => (
              <tr key={row.month}>
                <th scope="row">{row.month}</th>
                <td>
                  {row.activeDays}/{row.days}
                </td>
                <td>{row.matches}</td>
                <td>{row.racks}</td>
                <td>{number(row.winRate, "%")}</td>
                <td>{number(row.racksPerActiveDay)}</td>
                <td>
                  <button type="button" className="apa-secondary" onClick={() => onSelect(row.from, row.to)}>
                    Filter
                  </button>
                </td>
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}
