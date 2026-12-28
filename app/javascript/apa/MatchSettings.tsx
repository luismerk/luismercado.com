import type { SavedPracticeMatch, PracticeMetadata } from "../types/practice";
import { MatchForm } from "./MatchForm";

export type MatchConfirmation = "" | "undo" | "finish" | "delete";

const confirmationMessages = {
  undo: "Restore the last game to live scoring?",
  finish: "End this open-ended match?",
  delete: "Permanently delete this match and all its games?",
};

interface MatchSettingsProps {
  match: SavedPracticeMatch;
  names: string[];
  selfName: string;
  busy: boolean;
  editing: boolean;
  confirm: MatchConfirmation;
  onSave: (data: PracticeMetadata) => void;
  onEdit: (editing: boolean) => void;
  onConfirmChange: (value: MatchConfirmation) => void;
  onConfirm: (value: Exclude<MatchConfirmation, "">) => Promise<boolean>;
}

export function MatchSettings({
  match,
  names,
  selfName,
  busy,
  editing,
  confirm,
  onSave,
  onEdit,
  onConfirmChange,
  onConfirm,
}: MatchSettingsProps) {
  return (
    <section className="apa-card">
      <h2>Match settings</h2>
      {editing ? (
        <MatchForm
          match={match}
          names={names}
          selfName={selfName}
          busy={busy}
          onSave={(data) => onSave(data)}
          onCancel={() => onEdit(false)}
        />
      ) : (
        <div className="apa-roster-actions">
          <button className="apa-secondary" disabled={busy} onClick={() => onEdit(true)}>
            Edit match
          </button>
          <button
            className="apa-secondary apa-practice-danger"
            disabled={busy}
            onClick={() => onConfirmChange("delete")}
          >
            Delete match
          </button>
        </div>
      )}
      {confirm && (
        <div role="alert" className="apa-practice-confirm">
          <p>{confirmationMessages[confirm]}</p>
          <div className="apa-roster-actions">
            <button
              disabled={busy}
              onClick={async () => {
                if (await onConfirm(confirm)) {
                  onConfirmChange("");
                }
              }}
            >
              Confirm
            </button>
            <button className="apa-secondary" disabled={busy} onClick={() => onConfirmChange("")}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
