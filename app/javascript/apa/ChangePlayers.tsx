import { useState } from "react";
import type { SavedPracticeMatch, PlayerPair } from "../types/practice";
import type { MatchFormProps } from "./MatchForm";
import { displayName } from "./practicePresentation";
import { toNames, distinct } from "./practiceFormHelpers";
import { PlayerFields } from "./PlayerFields";

type ChangePlayersProps = Omit<MatchFormProps, "match" | "onSave"> & {
  match: SavedPracticeMatch;
  onSave: (data: PlayerPair) => void;
};

export function ChangePlayers({ match, names, selfName, busy, onSave, onCancel }: ChangePlayersProps) {
  const [first, setFirst] = useState(displayName(match.player_name, selfName));
  const [second, setSecond] = useState(displayName(match.opponent_name, selfName));
  return (
    <form
      className="apa-roster-form apa-practice-form"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(toNames(first, second, names, selfName));
      }}
    >
      <PlayerFields
        first={first}
        second={second}
        setFirst={setFirst}
        setSecond={setSecond}
        names={names}
        selfName={selfName}
        disabled={busy}
      />
      <p className="apa-muted">Changes apply to the next game. Earlier games keep their players and results.</p>
      <div className="apa-roster-actions">
        <button disabled={busy || !distinct(first, second)}>Save players</button>
        <button type="button" className="apa-secondary" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
      </div>
    </form>
  );
}
