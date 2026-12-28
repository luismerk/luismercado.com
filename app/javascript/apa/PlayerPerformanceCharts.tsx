import type { ScoreObservation } from "../types/apa.ts";
import { isInteger, timestamp } from "../types/apa.ts";
import type { ProfileDrillHandler } from "./playerProfileDrilldown.ts";
import { profileSessionKey, profileSessionLabel } from "./playerProfileFilters";

function tone(rate: number | null) {
  if ((rate ?? 0) > 0.5) {
    return "positive";
  }
  return (rate ?? 0) < 0.5 ? "negative" : "neutral";
}

function barLabel(value: number | null, max: number) {
  if (value === null) {
    return "—";
  }
  return max === 1 ? Math.round(value * 100) + "%" : value.toFixed(2);
}

function metrics(rows: readonly ScoreObservation[]) {
  const wins = rows.filter((row) => row.won === true).length;
  const scored = rows.filter((row): row is ScoreObservation & { points: number } => isInteger(row.points));
  return {
    count: rows.length,
    wins,
    rate: rows.length ? wins / rows.length : null,
    ppm: scored.length ? scored.reduce((sum, row) => sum + row.points, 0) / scored.length : null,
  };
}

function Bar({ value, max, label, kind }: { value: number | null; max: number; label: string; kind: string }) {
  return (
    <div className="apa-profile-bar-row">
      <span>{label}</span>
      <div className="apa-profile-track" aria-hidden="true">
        <div
          className="apa-profile-fill"
          data-tone={kind}
          style={{ width: value === null ? "0%" : (100 * value) / max + "%" }}
        />
      </div>
      <strong>{barLabel(value, max)}</strong>
    </div>
  );
}

export default function PlayerPerformanceCharts({
  rows,
  allRows,
  onDrill,
}: {
  rows: readonly ScoreObservation[];
  allRows: readonly ScoreObservation[];
  onDrill?: ProfileDrillHandler;
}) {
  const dated = rows
    .filter(
      (row): row is ScoreObservation & { starts_at: string; skill_level: number } =>
        Boolean(row.starts_at) &&
        Number.isFinite(timestamp(row.starts_at)) &&
        isInteger(row.skill_level) &&
        row.skill_level >= 2 &&
        row.skill_level <= 7,
    )
    .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
  const first = dated.length ? Date.parse(dated[0].starts_at) : 0;
  const last = dated.length ? Date.parse(dated[dated.length - 1].starts_at) : 0;
  const x = (row: { starts_at: string }) =>
    first === last ? 330 : 44 + (570 * (Date.parse(row.starts_at) - first)) / (last - first);
  const y = (row: { skill_level: number }) => 20 + (7 - row.skill_level) * 26;
  const sessions = new Map<string, ScoreObservation[]>();
  [...allRows].reverse().forEach((row) => {
    const key = profileSessionKey(row);
    const matches = sessions.get(key) ?? [];
    matches.push(row);
    sessions.set(key, matches);
  });
  return (
    <>
      <SkillLevelProgression dated={dated} y={y} x={x} first={first} last={last} />
      <section className="apa-card">
        <h2>Session trends</h2>
        <p className="apa-muted">Sessions with recorded results matching the selected filters. PPM scale: 0–3.</p>
        {!sessions.size && <p>No imported results.</p>}
        {[...sessions.entries()].map(([key, matches]) => {
          const stats = metrics(matches);
          return (
            <div className="apa-profile-session" key={key}>
              <strong>{profileSessionLabel(matches[0])}</strong>
              <small> · {stats.count} matches</small>
              <Bar label="Win rate" value={stats.rate} max={1} kind={tone(stats.rate)} />
              <Bar label="PPM" value={stats.ppm} max={3} kind="accent" />
            </div>
          );
        })}
      </section>
      <MatchupPerformance rows={rows} onDrill={onDrill} />
    </>
  );
}

function SkillLevelProgression({
  dated,
  y,
  x,
  first,
  last,
}: {
  dated: (ScoreObservation & { starts_at: string; skill_level: number })[];
  y: (row: { skill_level: number }) => number;
  x: (row: { starts_at: string }) => number;
  first: number;
  last: number;
}) {
  return (
    <section className="apa-card">
      <h2>Skill-level progression</h2>
      <p className="apa-muted">
        Recorded match handicaps within the selected filters. Gaps in imported history do not establish when a handicap
        changed.
      </p>
      {dated.length ? (
        <>
          <svg
            className="apa-profile-chart"
            viewBox="0 0 650 185"
            role="img"
            aria-label="Recorded skill levels over time"
          >
            {[2, 3, 4, 5, 6, 7].map((sl) => (
              <g key={sl}>
                <text x="12" y={y({ skill_level: sl }) + 4} fill="currentColor" fontSize="12">
                  {sl}
                </text>
                <line
                  x1="44"
                  x2="614"
                  y1={y({ skill_level: sl })}
                  y2={y({ skill_level: sl })}
                  stroke="currentColor"
                  opacity=".15"
                />
              </g>
            ))}
            {dated.map((row) => (
              <circle key={row.external_id} cx={x(row)} cy={y(row)} r="4" fill="var(--apa-accent)">
                <title>{`${new Date(row.starts_at).toLocaleDateString()} · SL ${row.skill_level}`}</title>
              </circle>
            ))}
            <text x="44" y="178" fontSize="12" fill="currentColor">
              {new Date(first).toLocaleDateString()}
            </text>
            {first !== last && (
              <text x="614" y="178" textAnchor="end" fontSize="12" fill="currentColor">
                {new Date(last).toLocaleDateString()}
              </text>
            )}
          </svg>
          <p>
            First observed SL {dated[0].skill_level} · Last observed SL {dated[dated.length - 1].skill_level} ·{" "}
            {dated.length} dated matches
          </p>
        </>
      ) : (
        <p>No dated skill-level results.</p>
      )}
    </section>
  );
}

function MatchupPerformance({
  rows,
  onDrill,
}: {
  rows: readonly ScoreObservation[];
  onDrill: ProfileDrillHandler | undefined;
}) {
  return (
    <section className="apa-card">
      <h2>Matchup performance</h2>
      <p className="apa-muted">
        Against opponent skill levels matching the selected filters. Green: above 50%; red: below 50%; neutral: 50% or
        no results.
      </p>
      <div className="apa-profile-matchups">
        {[2, 3, 4, 5, 6, 7].map((sl) => {
          const stats = metrics(rows.filter((row) => row.opponent_skill_level === sl));
          return (
            <div key={sl} className="apa-profile-matchup" data-tone={stats.count ? tone(stats.rate) : "neutral"}>
              <small>SL {sl}</small>
              <strong>{stats.count ? Math.round((stats.rate ?? 0) * 100) + "%" : "—"}</strong>
              <small>{stats.count ? stats.wins + "/" + stats.count + " wins" : "No results"}</small>
              <small>PPM {stats.ppm === null ? "—" : stats.ppm.toFixed(2)}</small>
              {onDrill && stats.count > 0 && (
                <button
                  type="button"
                  className="apa-secondary"
                  onClick={() => onDrill("opponentSkill", "vs SL " + sl, sl)}
                >
                  View matches
                </button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
