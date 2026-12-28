import { useEffect, useState } from "react";

export function TurnElapsed({ startedAt }: { startedAt?: string | null }) {
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    if (!startedAt) {
      return;
    }
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [startedAt]);

  const start = startedAt ? Date.parse(startedAt) : NaN;
  const seconds = Math.max(0, Math.floor((now - start) / 1000));
  const minutesLabel = String(Math.floor(seconds / 60)).padStart(2, "0");
  const secondsLabel = String(seconds % 60).padStart(2, "0");
  const elapsed = Number.isFinite(seconds) ? `${minutesLabel}:${secondsLabel}` : "--:--";

  return (
    <small className="apa-mobile-turn-elapsed" aria-label={`Turn elapsed time ${elapsed}`}>
      {elapsed}
    </small>
  );
}
