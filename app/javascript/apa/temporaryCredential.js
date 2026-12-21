// One mounted dashboard only. No browser storage, cookie, URL, server persistence,
// timers or implicit requests. Only explicitly submitted temporary probes use it.
export function createTemporaryCredential() {
  let token = "";
  let generation = 0;
  const listeners = new Set();
  let snapshot = { mode: "configured", teams: null };

  function publish(mode, teams = null) {
    snapshot = { mode, teams };
    listeners.forEach(listener => listener());
  }

  function clear() {
    token = "";
    generation += 1;
    publish("configured");
  }

  function invalidate() {
    token = "";
    generation += 1;
    publish("replacement_required");
  }

  return {
    has: () => token !== "",
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    set(value) {
      token = value;
      generation += 1;
      publish("temporary");
    },
    clear,
    async request({ teamId, csrf, signal, fetcher = globalThis.fetch }) {
      if (!token) throw new Error("Enter an APA authorization token first.");
      const currentGeneration = generation;
      const response = await fetcher(teamId === undefined ? "/api/temporary-connection" : "/api/temporary-connection/roster", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        signal,
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          "X-CSRF-Token": csrf || ""
        },
        body: JSON.stringify({
          confirmed: true,
          temporary_token: token,
          ...(teamId === undefined ? {} : { roster: { team_id: teamId } })
        })
      });
      if (signal?.aborted) throw new Error("Request cancelled.");
      if (response.status === 401) {
        if (generation === currentGeneration) invalidate();
        throw new Error("Your dashboard session expired. Sign in again.");
      }
      const result = (await response.json().catch(() => ({}))) ?? {};
      if (!response.ok) {
        if (!signal?.aborted && generation === currentGeneration && response.status === 422 &&
            ["credential_expired", "credential_rejected", "credential_invalid"].includes(result.code)) {
          invalidate();
        }
        throw new Error(result.error || (response.status === 429 ? "Wait before refreshing APA data." : "Unable to retrieve APA data. Try again later."));
      }
      if (signal?.aborted || generation !== currentGeneration) throw new Error("Request cancelled.");
      if (teamId === undefined && Array.isArray(result.teams)) publish("temporary", result.teams);
      return result;
    }
  };
}
