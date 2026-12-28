import type { PracticeMatch } from "../types/practice";
import "./turnTiming.css";
import { TimingMetrics } from "./TimingMetrics";
import { TimingComparison } from "./TimingComparison";
import { collectTurnTiming, average } from "./collectTurnTiming";
import { timingLabel } from "./turnIntervals";
export { gameInterval, timingLabel } from "./turnIntervals";

export function TurnTiming({
  matches,
  player,
  opponent,
}: {
  matches: PracticeMatch[];
  player: string;
  opponent: string;
}) {
  const { intervals, estimates, measured, rivals, wins, losses, eligible } = collectTurnTiming(
    matches,
    player,
    opponent,
  );
  const buckets = [
    { label: "Under 30s", min: 0, max: 30 },
    { label: "30–59s", min: 30, max: 60 },
    { label: "1–2 min", min: 60, max: 120 },
    { label: "2+ min", min: 120, max: Infinity },
  ];
  return (
    <div className="timing-dashboard">
      <MeasuredTurnDurations measured={measured} rivals={rivals} buckets={buckets} />
      <section className="apa-card timing-section">
        <h2>Turn duration and success</h2>
        <p className="apa-muted">Average of per-game turn averages, grouped by result.</p>
        {wins.length || losses.length ? (
          <TimingComparison
            rows={[
              { label: "Games won", values: wins, tone: "win" },
              { label: "Games lost", values: losses, tone: "loss" },
            ]}
            unit={"games"}
          />
        ) : (
          <div className="timing-empty">No measured game results to compare yet.</div>
        )}
        <p className="apa-muted">Partial timing coverage and longer successful runs can influence these comparisons.</p>
      </section>
      <HistoricalGameIntervals intervals={intervals} estimates={estimates} eligible={eligible} />
    </div>
  );
}

function MeasuredTurnDurations({
  measured,
  rivals,
  buckets,
}: {
  measured: number[];
  rivals: number[];
  buckets: { label: string; min: number; max: number }[];
}) {
  return (
    <section className="apa-card timing-section">
      <div className="timing-heading">
        <h2>Measured turn durations</h2>
        <span className="timing-tag">Recorded</span>
      </div>
      {measured.length ? (
        <>
          <TimingMetrics values={measured} sampleLabel={"Recorded turns"} />
          <h3>Player comparison</h3>
          <TimingComparison
            rows={[
              { label: "Selected player", values: measured, tone: "primary" },
              { label: "Opponents", values: rivals, tone: "secondary" },
            ]}
            unit={"turns"}
          />
          <h3>Turn duration distribution</h3>
          <div className="timing-comparison">
            {buckets.map((bucket) => {
              const count = measured.filter((value) => value >= bucket.min && value < bucket.max).length;
              const percent = (count / measured.length) * 100;
              return (
                <div className="timing-row" key={bucket.label}>
                  <div className="timing-row-label">
                    <span>{bucket.label}</span>
                    <strong>
                      {count} · {percent.toFixed(0)}%
                    </strong>
                  </div>
                  <div className="timing-track" aria-hidden="true">
                    <div className="timing-fill timing-primary" style={{ width: `${percent}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </>
      ) : (
        <div className="timing-empty">
          <strong>No measured turns yet</strong>
          <p>
            Complete a game with turn tracking enabled to see actual player durations here. Older games may only have
            historical interval estimates.
          </p>
        </div>
      )}
    </section>
  );
}

function HistoricalGameIntervals({
  intervals,
  estimates,
  eligible,
}: {
  intervals: number[];
  estimates: number[];
  eligible: number;
}) {
  return (
    <section className="apa-card timing-section">
      <div className="timing-heading">
        <h2>Historical game intervals</h2>
        <span className="timing-tag">Estimated</span>
      </div>
      {intervals.length ? (
        <>
          <TimingMetrics values={intervals} sampleLabel={"Game intervals"} />
          <div className="timing-highlight">
            <span>Estimated average time per turn · both players</span>
            <strong>{timingLabel(average(estimates))}</strong>
          </div>
          <div className="timing-row-label">
            <span>Historical coverage</span>
            <strong>
              {intervals.length} / {eligible} games
            </strong>
          </div>
          <div className="timing-track" aria-hidden="true">
            <div
              className="timing-fill timing-secondary"
              style={{ width: `${eligible ? (intervals.length / eligible) * 100 : 0}%` }}
            />
          </div>
        </>
      ) : (
        <div className="timing-empty">No valid game interval timestamps in this selection.</div>
      )}
      <p className="apa-muted">
        First-game intervals start at match creation; subsequent intervals start at the previous game completion.
        Intervals include setup, racking and breaks. They are not measured playing time.
      </p>
    </section>
  );
}
