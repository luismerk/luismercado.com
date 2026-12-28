import { useState, type FormEvent } from "react";
import type {
  SavedPracticeMatch,
  PracticeMetadata,
  GameType,
  RaceUnit,
  Classification,
  RaceFormat,
} from "../types/practice";
import { SELF } from "./practiceStatistics";
import { choice, displayName, localDate } from "./practicePresentation";
import {
  disciplineChoices,
  unitChoices,
  classifications,
  draftIsEmpty,
  toNames,
  distinct,
} from "./practiceFormHelpers";
import { PlayerFields } from "./PlayerFields";
import { RaceFormatFields } from "./MatchRaceFields";

export type MatchFormProps = {
  match?: SavedPracticeMatch;
  names: string[];
  selfName: string;
  busy: boolean;
  onSave: (data: PracticeMetadata) => void;
  onCancel?: () => void;
};

function initialFormat(match?: SavedPracticeMatch): RaceFormat {
  if (match?.player_race_to == null) {
    return "open";
  }
  return match.player_race_to === match.opponent_race_to ? "even" : "handicap";
}

export function MatchForm({ match, names, selfName, busy, onSave, onCancel }: MatchFormProps) {
  const {
    first,
    setFirst,
    second,
    setSecond,
    gameType,
    setGameType,
    unit,
    setUnit,
    classification,
    setClassification,
    trackScratches,
    setTrackScratches,
    date,
    setDate,
    format,
    setFormat,
    player,
    setPlayer,
    opponent,
    setOpponent,
    points,
    targetUnit,
    apaTargets,
    resetTargets,
    locked,
  } = useMatchForm(match, selfName);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSave({
      ...(locked && match
        ? { player_name: match.player_name, opponent_name: match.opponent_name }
        : toNames(first, second, names, selfName)),
      played_on: date,
      ...(gameType === "eight_ball"
        ? { game_type: gameType, race_unit: "racks" }
        : { game_type: gameType, race_unit: unit }),
      track_scratches: trackScratches,
      classification,
      player_race_to: format === "open" ? null : Number(player),
      opponent_race_to: format === "open" ? null : Number(format === "even" ? player : opponent),
    });
  }
  return (
    <form className="apa-roster-form apa-practice-form" onSubmit={submit}>
      <PlayerFields
        first={first}
        second={second}
        setFirst={setFirst}
        setSecond={setSecond}
        names={names}
        selfName={selfName}
        disabled={Boolean(locked || busy)}
      />
      <label>
        Date
        <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
      </label>
      <MatchRulesFields
        gameType={gameType}
        busy={busy}
        match={match}
        setGameType={setGameType}
        setUnit={setUnit}
        resetTargets={resetTargets}
        unit={unit}
        classification={classification}
        setClassification={setClassification}
        trackScratches={trackScratches}
        setTrackScratches={setTrackScratches}
      />
      <RaceFormatFields
        format={format}
        setFormat={setFormat}
        targetUnit={targetUnit}
        player={player}
        setPlayer={setPlayer}
        opponent={opponent}
        setOpponent={setOpponent}
        points={points}
        apaTargets={apaTargets}
      />
      <div className="apa-roster-actions">
        <button disabled={busy || !distinct(first, second)}>{match ? "Save match" : "Start match"}</button>
        {onCancel && (
          <button type="button" className="apa-secondary" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

function MatchRulesFields({
  gameType,
  busy,
  match,
  setGameType,
  setUnit,
  resetTargets,
  unit,
  classification,
  setClassification,
  trackScratches,
  setTrackScratches,
}: {
  gameType: GameType;
  busy: boolean;
  match: SavedPracticeMatch | undefined;
  setGameType: import("react").Dispatch<import("react").SetStateAction<GameType>>;
  setUnit: import("react").Dispatch<import("react").SetStateAction<RaceUnit>>;
  resetTargets: (type: GameType, scoring: RaceUnit) => void;
  unit: RaceUnit;
  classification: Classification;
  setClassification: import("react").Dispatch<import("react").SetStateAction<Classification>>;
  trackScratches: boolean;
  setTrackScratches: import("react").Dispatch<import("react").SetStateAction<boolean>>;
}) {
  return (
    <>
      <label>
        Game
        <select
          value={gameType}
          disabled={Boolean(busy || (match && (match.games.length > 0 || !draftIsEmpty(match))))}
          onChange={(e) => {
            const type = choice(e.target.value, disciplineChoices, gameType);
            const scoring = type === "nine_ball" ? "points" : "racks";
            setGameType(type);
            setUnit(scoring);
            resetTargets(type, scoring);
          }}
        >
          <option value="eight_ball">8-ball</option>
          <option value="nine_ball">9-ball</option>
        </select>
      </label>
      {gameType === "nine_ball" && (
        <label>
          Score by
          <select
            value={unit}
            onChange={(e) => {
              const scoring = choice(e.target.value, unitChoices, unit);
              setUnit(scoring);
              resetTargets(gameType, scoring);
            }}
          >
            <option value="points">Points (1 per regular ball, 2 for the 9)</option>
            <option value="racks">Racks won</option>
          </select>
        </label>
      )}
      <label>
        Classification
        <select
          value={classification}
          disabled={busy}
          onChange={(e) => setClassification(choice(e.target.value, classifications, classification))}
        >
          <option value="practice">Practice</option>
          <option value="competitive">Competitive</option>
        </select>
      </label>
      <label>
        Track scratches
        <select
          value={trackScratches ? "yes" : "no"}
          disabled={Boolean(busy || (match && !draftIsEmpty(match)))}
          onChange={(e) => setTrackScratches(e.target.value === "yes")}
        >
          <option value="yes">On — both players</option>
          <option value="no">Off</option>
        </select>
      </label>
    </>
  );
}

function useMatchForm(match: SavedPracticeMatch | undefined, selfName: string) {
  const {
    first,
    setFirst,
    second,
    setSecond,
    gameType,
    setGameType,
    unit,
    setUnit,
    classification,
    setClassification,
    trackScratches,
    setTrackScratches,
    date,
    setDate,
  } = useMatchMetadata(match, selfName);
  const [format, setFormat] = useState<RaceFormat>(initialFormat(match));
  const [player, setPlayer] = useState<number | string>(match?.player_race_to ?? 5);
  const points = gameType === "nine_ball" && unit === "points";
  const targetUnit: RaceUnit = points ? "points" : "racks";
  const apaTargets = [14, 19, 25, 31, 38, 46, 55, 65, 75];
  const resetTargets = (type: GameType, scoring: RaceUnit) => {
    if (!match) {
      const target = type === "nine_ball" && scoring === "points" ? 25 : 5;
      setPlayer(target);
      setOpponent(target);
    }
  };
  const [opponent, setOpponent] = useState<number | string>(match?.opponent_race_to ?? 5);
  const locked = match && ((match.player_race_to != null && match.games.length > 0) || !draftIsEmpty(match));
  return {
    first,
    setFirst,
    second,
    setSecond,
    gameType,
    setGameType,
    unit,
    setUnit,
    classification,
    setClassification,
    trackScratches,
    setTrackScratches,
    date,
    setDate,
    format,
    setFormat,
    player,
    setPlayer,
    opponent,
    setOpponent,
    points,
    targetUnit,
    apaTargets,
    resetTargets,
    locked,
  };
}

function useMatchMetadata(match: SavedPracticeMatch | undefined, selfName: string) {
  const [first, setFirst] = useState(displayName(match?.player_name ?? SELF, selfName));
  const [second, setSecond] = useState(match ? displayName(match.opponent_name, selfName) : "");
  const [gameType, setGameType] = useState<GameType>(match?.game_type || "eight_ball");
  const [unit, setUnit] = useState<RaceUnit>(match?.race_unit || "racks");
  const [classification, setClassification] = useState<Classification>(match?.classification || "practice");
  const [trackScratches, setTrackScratches] = useState(match?.track_scratches ?? true);
  const [date, setDate] = useState(match?.played_on || localDate());
  return {
    first,
    setFirst,
    second,
    setSecond,
    gameType,
    setGameType,
    unit,
    setUnit,
    classification,
    setClassification,
    trackScratches,
    setTrackScratches,
    date,
    setDate,
  };
}
