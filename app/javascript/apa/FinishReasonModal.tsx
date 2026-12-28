import { useEffect, useId, useRef, type ReactNode } from "react";

type FinishReasonModalProps = {
  children: ReactNode;
  onCancel: () => void;
  busy: boolean;
};

export function FinishReasonModal({ children, onCancel, busy }: FinishReasonModalProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const headingId = useId();

  useEffect(() => {
    const element = dialog.current;
    if (!element) {
      return;
    }
    if (typeof element.showModal === "function") {
      element.showModal();
    } else {
      element.setAttribute("open", "");
    }
    return () => {
      if (typeof element.close === "function" && element.open) {
        element.close();
      }
    };
  }, []);

  return (
    <dialog
      ref={dialog}
      className="apa-card apa-finish-dialog"
      aria-label="Select finish reason"
      aria-describedby={headingId}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) {
          onCancel();
        }
      }}
    >
      <div id={headingId}>{children}</div>
    </dialog>
  );
}
