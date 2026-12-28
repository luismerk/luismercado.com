import type { CounterDelta } from "../types/practice";

type CounterProps = {
  compact?: boolean;
  label: string;
  count: number;
  busy: boolean;
  addDisabled?: boolean;
  max?: number;
  onAdjust: (delta: CounterDelta) => void;
};

export function Counter({
  label,
  count,
  busy,
  addDisabled = false,
  max = 10000,
  compact = false,
  onAdjust,
}: CounterProps) {
  return (
    <div className={compact ? "apa-practice-counter apa-compact-counter" : "apa-practice-counter"}>
      <span>{label}</span>
      <strong aria-live="polite">{count}</strong>
      <div>
        <button
          type="button"
          className="apa-secondary"
          aria-label={"Subtract " + label}
          disabled={busy || count === 0}
          onClick={() => onAdjust(-1)}
        >
          −
        </button>
        <button
          type="button"
          aria-label={"Add " + label}
          disabled={busy || addDisabled || count >= max}
          onClick={() => onAdjust(1)}
        >
          +
        </button>
      </div>
    </div>
  );
}
