import { useEffect, useId, useRef, type ReactNode } from "react";

export function FinishReasonModal({ children, onCancel, busy }: { children: ReactNode; onCancel: () => void; busy: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const headingId = useId();
  useEffect(() => {
    const element = dialog.current;
    if (!element) {return;}
    if (typeof element.showModal === "function") {element.showModal();}
    else {element.setAttribute("open", "");}
    return () => { if (typeof element.close === "function" && element.open) {element.close();} };
  }, []);
  return (
<dialog ref={dialog} className="apa-card apa-finish-dialog" aria-label="Select finish reason" aria-describedby={headingId} onCancel={event => { event.preventDefault(); if (!busy) {onCancel();} }}>
    <div id={headingId}>{children}</div>
  </dialog>
);
}
