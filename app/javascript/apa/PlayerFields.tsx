import { useId } from "react";
import { opponentKey } from "./practiceStatistics";
import { displayName } from "./practicePresentation";

export type PlayerFieldsProps = {
  first: string;
  second: string;
  setFirst: (value: string) => void;
  setSecond: (value: string) => void;
  names: string[];
  selfName: string;
  disabled: boolean;
};

export function PlayerFields({ first, second, setFirst, setSecond, names, selfName, disabled }: PlayerFieldsProps) {
  const listId = useId();
  return (
    <>
      <label>
        Player 1
        <input
          required
          maxLength={80}
          list={listId}
          value={first}
          disabled={disabled}
          onChange={(e) => setFirst(e.target.value)}
        />
      </label>
      <label>
        Player 2
        <input
          required
          maxLength={80}
          list={listId}
          value={second}
          disabled={disabled}
          onChange={(e) => setSecond(e.target.value)}
        />
      </label>
      <datalist id={listId}>
        {names.map((name) => (
          <option key={opponentKey(name)} value={displayName(name, selfName)} />
        ))}
      </datalist>
    </>
  );
}
