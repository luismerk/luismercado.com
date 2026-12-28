import type { ScheduleMatch, PlayerId, LineupPlayer } from "../types/apa.ts";
import type { Lineup } from "./lineupCombinations.ts";
import type { ProjectedLineup } from "./lineupProjection.ts";
import { knownSkill, skillLabel } from "./lineupCombinations";

export function PlanningWorkflow({
  match,
  opponents,
  stage,
  setStage,
  available,
  candidates,
  preferred,
  saving,
  save,
  message,
}: {
  match: ScheduleMatch | undefined;
  opponents: (LineupPlayer & { id: number; skill_level: number })[];
  stage: string;
  setStage: import("react").Dispatch<import("react").SetStateAction<string>>;
  available: number;
  candidates: (Lineup<PlayerId> | ProjectedLineup<Lineup<PlayerId>>)[];
  preferred: PlayerId[];
  saving: boolean;
  save: () => Promise<void>;
  message: string;
}) {
  return (
    <section className="apa-card">
      <h2>Match workflow</h2>
      <div className="apa-workflow-stages" role="group" aria-label="Planning stage">
        {[
          ["prepare", "1. Preparation"],
          ["strategy", "2. Matchup strategy"],
          ...(match && opponents.length > 0 ? [["live", "3. Live match"]] : []),
        ].map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={stage === key ? "" : "apa-secondary"}
            aria-pressed={stage === key}
            onClick={() => setStage(key)}
          >
            {label}
          </button>
        ))}
      </div>
      <p className="apa-muted">
        {available} eligible · {candidates.length} legal lineups ·{" "}
        {preferred.length === 5 ? "Lineup selected" : "No lineup selected"}
      </p>
      {match && (
        <button type="button" className="apa-secondary" disabled={saving} onClick={save}>
          Save current plan
        </button>
      )}
      {message && <p role="status">{message}</p>}
    </section>
  );
}

export function AvailabilityPanel({
  available,
  required,
  candidates,
  players,
  unavailable,
  toggleAvailability,
  setPreferred,
  toggleRequired,
  setUnavailable,
  setRequired,
}: {
  available: number;
  required: PlayerId[];
  candidates: (Lineup<PlayerId> | ProjectedLineup<Lineup<PlayerId>>)[];
  players: LineupPlayer[];
  unavailable: PlayerId[];
  toggleAvailability: (id: PlayerId) => void;
  setPreferred: import("react").Dispatch<import("react").SetStateAction<PlayerId[]>>;
  toggleRequired: (id: PlayerId) => void;
  setUnavailable: import("react").Dispatch<import("react").SetStateAction<PlayerId[]>>;
  setRequired: import("react").Dispatch<import("react").SetStateAction<PlayerId[]>>;
}) {
  return (
    <section className="apa-card apa-lineup-availability">
      <h2>1. Who is available?</h2>
      <div className="apa-lineup-summary">
        <span>
          <strong>{available}</strong> Eligible
        </span>
        <span>
          <strong>{required.length}</strong> Must play
        </span>
        <span>
          <strong>{candidates.length}</strong> Valid lineups
        </span>
      </div>
      <p className="apa-muted">
        Everyone is available by default. Uncheck absent players or mark must-play players. Unrated players count as
        provisional SL3; confirm any existing or league-assigned handicap before play.
      </p>
      <PlayerAvailabilityGrid
        players={players}
        unavailable={unavailable}
        required={required}
        toggleAvailability={toggleAvailability}
        setPreferred={setPreferred}
        toggleRequired={toggleRequired}
        setUnavailable={setUnavailable}
        setRequired={setRequired}
      />
    </section>
  );
}

function PlayerAvailabilityGrid({
  players,
  unavailable,
  required,
  toggleAvailability,
  setPreferred,
  toggleRequired,
  setUnavailable,
  setRequired,
}: {
  players: LineupPlayer[];
  unavailable: PlayerId[];
  required: PlayerId[];
  toggleAvailability: (id: PlayerId) => void;
  setPreferred: import("react").Dispatch<import("react").SetStateAction<PlayerId[]>>;
  toggleRequired: (id: PlayerId) => void;
  setUnavailable: import("react").Dispatch<import("react").SetStateAction<PlayerId[]>>;
  setRequired: import("react").Dispatch<import("react").SetStateAction<PlayerId[]>>;
}) {
  return (
    <div className="apa-roster-form apa-lineup-availability-grid">
      {players.map((player) => (
        <div
          role="group"
          aria-label={player.name}
          key={player.id}
          className="apa-lineup-player"
          data-unavailable={unavailable.includes(player.id)}
          data-required={required.includes(player.id)}
        >
          <div className="apa-availability-identity">
            <span
              className="apa-team-skill"
              data-level={player.skill_level}
              aria-label={`Skill level ${skillLabel(player)}`}
            >
              {player.skill_level ?? "?"}
            </span>
            <div>
              <strong>{player.name}</strong>
              {player.provisional_skill && <small>Provisional SL3</small>}
            </div>
          </div>
          <div className="apa-availability-controls">
            <label className="apa-confirm">
              <input
                type="checkbox"
                checked={!unavailable.includes(player.id)}
                onChange={() => {
                  toggleAvailability(player.id);
                  setPreferred([]);
                }}
              />{" "}
              Available
            </label>
            <label className="apa-confirm">
              <input
                type="checkbox"
                checked={required.includes(player.id)}
                disabled={!knownSkill(player) || unavailable.includes(player.id)}
                onChange={() => {
                  toggleRequired(player.id);
                  setPreferred([]);
                }}
              />{" "}
              Must play
            </label>
          </div>
        </div>
      ))}
      <div className="apa-roster-actions">
        <button
          type="button"
          className="apa-secondary"
          onClick={() => {
            setUnavailable([]);
            setRequired([]);
            setPreferred([]);
          }}
        >
          Reset availability
        </button>
      </div>
    </div>
  );
}
