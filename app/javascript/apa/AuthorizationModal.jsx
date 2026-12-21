import { useEffect, useRef } from "react";
import TemporaryConnection from "./TemporaryConnection";

export default function AuthorizationModal({ credential, configuredConnection, onDismiss }) {
  const dialog = useRef(null);

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => { if (element.open) element.close(); };
  }, []);

  return (
    <dialog ref={dialog} className="apa-authorization-dialog" aria-labelledby="apa-authorization-heading" onCancel={event => {
      event.preventDefault();
      onDismiss();
    }}>
      <TemporaryConnection credential={credential} mode="replacement_required" configuredConnection={configuredConnection} headingId="apa-authorization-heading" />
      <div className="apa-roster-actions">
        <button className="apa-secondary" type="button" onClick={onDismiss}>Not now</button>
      </div>
    </dialog>
  );
}
