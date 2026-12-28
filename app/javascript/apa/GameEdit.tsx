import { useState } from "react";
import type {
  SavedPracticeGame,
  SavedPracticeMatch,
  GameEditPayload,
  LiveCounter,
  PlayerSide,
  FinishReason,
  ScratchCounter,
} from "../types/practice";
import { pointCount } from "./practiceStatistics";
import { choice, displayName } from "./practicePresentation";
import { nullableSide, sides, finishLabels, scratchCounters, counters, toNames, distinct } from "./practiceFormHelpers";
import { PlayerFields } from "./PlayerFields";

export type GameEditProps = {
  game: SavedPracticeGame;
  match: SavedPracticeMatch;
  names: string[];
  selfName: string;
  busy: boolean;
  onSave: (data: GameEditPayload) => void;
  onCancel: () => void;
};

export function GameEdit({ game, match, names, selfName, busy, onSave, onCancel }: GameEditProps) {
  const [values, setValues] = useState<Record<LiveCounter, string | number> & { winner: PlayerSide }>(() => ({
    innings: game.innings,
    player_defensive_shots: game.player_defensive_shots,
    opponent_defensive_shots: game.opponent_defensive_shots,
    winner: game.winner,
    player_scratches: game.player_scratches ?? 0,
    opponent_scratches: game.opponent_scratches ?? 0,
  }));
  const [scratchRecorded, setScratchRecorded] = useState(
    game.player_scratches != null && game.opponent_scratches != null,
  );
  const [finishReason, setFinishReason] = useState<FinishReason | "">(game.finish_reason || "");
  const [breaker, setBreaker] = useState<PlayerSide | "">(game.breaker || "");
  const losingScratchCounter = values.winner === "player" ? "opponent_scratches" : "player_scratches";
  const minimum = (key: ScratchCounter) => (finishReason === "eight_scratch" && key === losingScratchCounter ? 1 : 0);
  const [first, setFirst] = useState(displayName(game.player_name, selfName));
  const [second, setSecond] = useState(displayName(game.opponent_name, selfName));
  const nine = match.game_type === "nine_ball";
  const [order, setOrder] = useState(nine ? game.point_order.slice(0, -2) : "");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const fields = {
          game_id: game.id,
          winner: values.winner,
          breaker: breaker || null,
          innings: Number(values.innings),
          player_defensive_shots: Number(values.player_defensive_shots),
          opponent_defensive_shots: Number(values.opponent_defensive_shots),
          player_scratches: scratchRecorded ? Number(values.player_scratches) : null,
          opponent_scratches: scratchRecorded ? Number(values.opponent_scratches) : null,
          ...(nine ? { point_order: order } : { finish_reason: finishReason || null }),
        };
        if (match.player_race_to == null) {
          onSave({ ...fields, ...toNames(first, second, names, selfName) });
        } else {
          onSave(fields);
        }
      }}
      className="apa-roster-form apa-practice-form"
    >
      <PlayerFields
        first={first}
        second={second}
        setFirst={setFirst}
        setSecond={setSecond}
        names={names}
        selfName={selfName}
        disabled={match.player_race_to != null || busy}
      />
      {nine && (
        <RegularBallOrder order={order} busy={busy} setOrder={setOrder} first={first} second={second} values={values} />
      )}
      <label>
        Breaker
        <select value={breaker} onChange={(e) => setBreaker(nullableSide(e.target.value) || "")}>
          <option value="">Not recorded</option>
          <option value="player">{first || "Player 1"}</option>
          <option value="opponent">{second || "Player 2"}</option>
        </select>
      </label>
      <label>
        Winner
        <select
          value={values.winner}
          onChange={(e) => setValues((old) => ({ ...old, winner: choice(e.target.value, sides, old.winner) }))}
        >
          <option value="player">{first || "Player 1"}</option>
          <option value="opponent">{second || "Player 2"}</option>
        </select>
      </label>
      {!nine && <FinishReasonField finishReason={finishReason} setFinishReason={setFinishReason} />}
      <GameCounterFields
        scratchRecorded={scratchRecorded}
        setScratchRecorded={setScratchRecorded}
        first={first}
        second={second}
        minimum={minimum}
        values={values}
        setValues={setValues}
        finishReason={finishReason}
      />
      <div className="apa-roster-actions">
        <button disabled={busy || !distinct(first, second)}>Save game</button>
        <button type="button" className="apa-secondary" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function RegularBallOrder({
  order,
  busy,
  setOrder,
  first,
  second,
  values,
}: {
  order: string;
  busy: boolean;
  setOrder: import("react").Dispatch<import("react").SetStateAction<string>>;
  first: string;
  second: string;
  values: Record<LiveCounter, string | number> & { winner: PlayerSide };
}) {
  return (
    <div className="apa-roster-form">
      <h3>Regular ball scoring order</h3>
      <p className="apa-muted">
        Record the one-point balls in order; the selected rack winner receives two additional points for the 9. Tap a
        recorded ball to switch its player.
      </p>
      <div className="apa-roster-actions">
        {[...order].map((digit, index) => (
          <button
            key={index}
            type="button"
            className="apa-secondary"
            disabled={busy}
            onClick={() => setOrder((old) => old.slice(0, index) + (digit === "1" ? "2" : "1") + old.slice(index + 1))}
          >
            {digit === "1" ? first : second}
          </button>
        ))}
      </div>
      <div className="apa-roster-actions">
        <button type="button" disabled={busy || order.length >= 8} onClick={() => setOrder((old) => old + "1")}>
          +1 {first}
        </button>
        <button type="button" disabled={busy || order.length >= 8} onClick={() => setOrder((old) => old + "2")}>
          +1 {second}
        </button>
        <button
          type="button"
          className="apa-secondary"
          disabled={busy || !order.length}
          onClick={() => setOrder((old) => old.slice(0, -1))}
        >
          Undo last ball
        </button>
      </div>
      <p>
        {first}: {pointCount(order, "1") + (values.winner === "player" ? 2 : 0)} pts · {second}:{" "}
        {pointCount(order, "2") + (values.winner === "opponent" ? 2 : 0)} pts
      </p>
    </div>
  );
}

function FinishReasonField({
  finishReason,
  setFinishReason,
}: {
  finishReason: "" | FinishReason;
  setFinishReason: import("react").Dispatch<import("react").SetStateAction<"" | FinishReason>>;
}) {
  return (
    <label>
      Finish reason
      <select
        value={finishReason}
        onChange={(e) =>
          setFinishReason(
            choice(
              e.target.value,
              ["", "eight_made", "eight_scratch", "eight_wrong_pocket", "eight_early", "eight_on_break"],
              finishReason,
            ),
          )
        }
      >
        <option value="">Other / unspecified</option>
        {Object.entries(finishLabels).map(([key, label]) => (
          <option key={key} value={key}>
            {label}
          </option>
        ))}
      </select>
    </label>
  );
}

function GameCounterFields({
  scratchRecorded,
  setScratchRecorded,
  first,
  second,
  minimum,
  values,
  setValues,
  finishReason,
}: {
  scratchRecorded: boolean;
  setScratchRecorded: import("react").Dispatch<import("react").SetStateAction<boolean>>;
  first: string;
  second: string;
  minimum: (key: ScratchCounter) => 0 | 1;
  values: Record<LiveCounter, string | number> & { winner: PlayerSide };
  setValues: import("react").Dispatch<
    import("react").SetStateAction<Record<LiveCounter, string | number> & { winner: PlayerSide }>
  >;
  finishReason: "" | FinishReason;
}) {
  return (
    <>
      <label>
        Scratch totals
        <select value={scratchRecorded ? "yes" : "no"} onChange={(e) => setScratchRecorded(e.target.value === "yes")}>
          <option value="yes">Recorded</option>
          <option value="no">Not recorded</option>
        </select>
      </label>
      {scratchRecorded &&
        scratchCounters.map((key, i) => (
          <label key={key}>
            {[first, second][i]} scratches
            <input
              type="number"
              required
              min={minimum(key)}
              max="10000"
              value={values[key]}
              onChange={(e) => setValues((old) => ({ ...old, [key]: e.target.value }))}
            />
          </label>
        ))}
      {scratchRecorded && finishReason === "eight_scratch" && (
        <p className="apa-muted">The losing player's total must include the final scratch.</p>
      )}
      {counters.map((key, i) => (
        <label key={key}>
          {["Innings", first + " defenses", second + " defenses"][i]}
          <input
            type="number"
            required
            min="0"
            max="10000"
            value={values[key]}
            onChange={(e) => setValues((old) => ({ ...old, [key]: e.target.value }))}
          />
        </label>
      ))}
    </>
  );
}
