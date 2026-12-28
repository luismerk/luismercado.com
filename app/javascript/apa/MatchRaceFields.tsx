import type { RaceFormat } from "../types/practice";
import { choice } from "./practicePresentation";
import { formatChoices } from "./practiceFormHelpers";

export function RaceFormatFields({
  format,
  setFormat,
  targetUnit,
  player,
  setPlayer,
  opponent,
  setOpponent,
  points,
  apaTargets,
}: {
  format: RaceFormat;
  setFormat: import("react").Dispatch<import("react").SetStateAction<RaceFormat>>;
  targetUnit: "racks" | "points";
  player: string | number;
  setPlayer: import("react").Dispatch<import("react").SetStateAction<string | number>>;
  opponent: string | number;
  setOpponent: import("react").Dispatch<import("react").SetStateAction<string | number>>;
  points: boolean;
  apaTargets: number[];
}) {
  return (
    <>
      <label>
        Match format
        <select value={format} onChange={(e) => setFormat(choice(e.target.value, formatChoices, format))}>
          <option value="open">Open-ended</option>
          <option value="even">Even race</option>
          <option value="handicap">Handicapped race</option>
        </select>
      </label>
      {format !== "open" && (
        <label>
          {format === "even" ? `${targetUnit} to win (both)` : `Player 1 ${targetUnit} to win`}
          <input type="number" min="1" max="99" required value={player} onChange={(e) => setPlayer(e.target.value)} />
        </label>
      )}
      {format === "handicap" && (
        <label>
          Player 2 {targetUnit} to win
          <input
            type="number"
            min="1"
            max="99"
            required
            value={opponent}
            onChange={(e) => setOpponent(e.target.value)}
          />
        </label>
      )}
      {points && format !== "open" && (
        <ApaTargetPresets
          format={format}
          apaTargets={apaTargets}
          player={player}
          setPlayer={setPlayer}
          opponent={opponent}
          setOpponent={setOpponent}
        />
      )}
    </>
  );
}

function ApaTargetPresets({
  format,
  apaTargets,
  player,
  setPlayer,
  opponent,
  setOpponent,
}: {
  format: "even" | "handicap";
  apaTargets: number[];
  player: string | number;
  setPlayer: import("react").Dispatch<import("react").SetStateAction<string | number>>;
  opponent: string | number;
  setOpponent: import("react").Dispatch<import("react").SetStateAction<string | number>>;
}) {
  return (
    <div className="apa-roster-form">
      <label>
        {format === "even" ? "APA skill level preset (both)" : "Player 1 APA skill level preset"}
        <select
          value={apaTargets.includes(Number(player)) ? String(apaTargets.indexOf(Number(player)) + 1) : ""}
          onChange={(e) => {
            if (e.target.value) {
              setPlayer(apaTargets[Number(e.target.value) - 1]);
            }
          }}
        >
          <option value="">Custom target</option>
          {apaTargets.map((target, i) => (
            <option key={target} value={i + 1}>
              SL {i + 1} — {target} points
            </option>
          ))}
        </select>
      </label>
      {format === "handicap" && (
        <label>
          Player 2 APA skill level preset
          <select
            value={apaTargets.includes(Number(opponent)) ? String(apaTargets.indexOf(Number(opponent)) + 1) : ""}
            onChange={(e) => {
              if (e.target.value) {
                setOpponent(apaTargets[Number(e.target.value) - 1]);
              }
            }}
          >
            <option value="">Custom target</option>
            {apaTargets.map((target, i) => (
              <option key={target} value={i + 1}>
                SL {i + 1} — {target} points
              </option>
            ))}
          </select>
        </label>
      )}
      <p className="apa-muted">You can enter custom targets directly above.</p>
    </div>
  );
}
