import type { FinishReason } from "../types/practice";
import { FinishReasonModal } from "./FinishReasonModal";

type RackFinishDialogProps = {
  winnerName: string;
  loserName: string;
  busy: boolean;
  trackScratches: boolean;
  onFinish: (reason: FinishReason | null) => void;
  onCancel: () => void;
};

export function RackFinishDialog({
  winnerName, loserName, busy, trackScratches, onFinish, onCancel,
}: RackFinishDialogProps) {
  return (
    <FinishReasonModal busy={busy} onCancel={onCancel}>
          <h3>How did {winnerName} win?</h3>
          <div className="apa-roster-actions">
            <button disabled={busy} onClick={() => onFinish("eight_made")}>
              {winnerName} made the 8-ball
            </button>
            <button disabled={busy} onClick={() => onFinish("eight_scratch")}>
              {loserName} scratched on the 8-ball *
            </button>
            <button disabled={busy} onClick={() => onFinish("eight_wrong_pocket")}>
              {loserName} made the 8 in the wrong pocket
            </button>
            <button disabled={busy} onClick={() => onFinish("eight_early")}>
              {loserName} accidentally made the 8-ball early
            </button>
            <button disabled={busy} onClick={() => onFinish("eight_on_break")}>
              {winnerName} made the 8 on the break ★
            </button>
            <button disabled={busy} onClick={() => onFinish(null)}>
              Other / unspecified
            </button>
            <button disabled={busy} className="apa-secondary" onClick={onCancel}>Cancel</button>
          </div>
          {trackScratches && <p className="apa-muted">A scratch on the 8 adds one scratch to the losing player automatically. Do not count that final scratch separately.</p>}
        </FinishReasonModal>
  );
}
