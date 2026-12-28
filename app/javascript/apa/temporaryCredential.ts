import type { NamedTeam, RosterPlayer } from "../types/apa.ts";
type CredentialMode = "configured" | "temporary" | "replacement_required";
interface CredentialSnapshot {
  mode: CredentialMode;
  teams: NamedTeam[] | null;
}
interface CredentialOptions {
  teamId?: string;
  csrf?: string;
  signal?: AbortSignal;
  fetcher?: typeof fetch;
  testing?: boolean;
}
interface CredentialResult {
  teams?: NamedTeam[];
  remembered?: boolean;
  code?: string;
  error?: string;
  roster?: { players: RosterPlayer[] };
  saved?: boolean;
}
interface TemporaryCredential {
  has: () => boolean;
  getSnapshot: () => CredentialSnapshot;
  isRemembered: () => boolean;
  replacementPrompt: () => number | null;
  subscribe: (listener: () => void) => () => boolean;
  set: (value: string) => void;
  clear: () => void;
  test: (options: CredentialOptions & { value: string }) => Promise<CredentialResult>;
  disconnect: (options: Pick<CredentialOptions, "csrf" | "fetcher">) => Promise<void>;
  restoreTeams: (options: CredentialOptions) => Promise<CredentialResult> | null;
  request: (options: CredentialOptions) => Promise<CredentialResult>;
}

// The dashboard supplies only cookie-backed authorization status, never the token.
// A newly entered value stays in memory until a successful test remembers it.
// No timers or JavaScript-accessible storage. A visit to Team may restore its live list.
export function createTemporaryCredential(initialMode: CredentialMode = "configured") {
  let token = "";
  let reloadSafe = initialMode === "temporary";
  let promptSequence = initialMode === "replacement_required" ? 1 : 0;
  let replacementPrompt = promptSequence || null;
  let generation = 0;
  const listeners = new Set<() => void>();
  let snapshot: CredentialSnapshot = {
    mode: ["temporary", "replacement_required"].includes(initialMode) ? initialMode : "configured",
    teams: null,
  };

  function publish(mode: CredentialMode, teams: NamedTeam[] | null = null) {
    snapshot = { mode, teams };
    listeners.forEach((listener) => listener());
  }

  function clear() {
    token = "";
    reloadSafe = false;
    replacementPrompt = null;
    generation += 1;
    publish("configured");
  }

  function invalidate(prompt = true) {
    token = "";
    reloadSafe = false;
    if (prompt) {
      replacementPrompt ??= ++promptSequence;
    } else {
      replacementPrompt = null;
    }
    generation += 1;
    publish("replacement_required");
  }

  const credential: TemporaryCredential = {
    has: () => snapshot.mode === "temporary",
    getSnapshot: () => snapshot,
    isRemembered: () => reloadSafe,
    replacementPrompt: () => replacementPrompt,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    set(value) {
      token = value;
      reloadSafe = false;
      replacementPrompt = null;
      generation += 1;
      publish("temporary");
    },
    clear,
    // Do not mount the live team view until the initial test succeeds.
    async test({ value, ...options }) {
      token = value;
      reloadSafe = false;
      generation += 1;
      publish("replacement_required");
      return credential.request({ ...options, testing: true });
    },
    async disconnect({ csrf, fetcher = globalThis.fetch }) {
      const response = await fetcher("/api/temporary-connection/disconnect", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json", Accept: "application/json", "X-CSRF-Token": csrf || "" },
        body: JSON.stringify({}),
      });
      if (!response.ok) {
        throw new Error("Unable to disconnect. Try again.");
      }
      clear();
    },
    restoreTeams(options) {
      if (snapshot.mode !== "temporary" || snapshot.teams !== null) {
        return null;
      }
      return credential.request(options);
    },
    request: (options) =>
      requestCredential(options, {
        getSnapshot: () => snapshot,
        getToken: () => token,
        getGeneration: () => generation,
        invalidate,
        accept: (result) => {
          reloadSafe = result.remembered === true;
          if (reloadSafe) {
            token = "";
          }
          replacementPrompt = null;
          publish("temporary", result.teams);
        },
        hasPrompt: () => replacementPrompt !== null,
      }),
  };
  return credential;
}

interface RequestContext {
  getSnapshot: () => CredentialSnapshot;
  getToken: () => string;
  getGeneration: () => number;
  invalidate: (prompt: boolean) => void;
  accept: (result: CredentialResult & { teams: NamedTeam[] }) => void;
  hasPrompt: () => boolean;
}
async function requestCredential(
  { teamId, csrf, signal, fetcher = globalThis.fetch, testing = false }: CredentialOptions,
  context: RequestContext,
) {
  if (context.getSnapshot().mode !== "temporary" && !(testing && context.getToken())) {
    throw new Error("Enter an APA authorization token first.");
  }
  const currentGeneration = context.getGeneration();
  const token = context.getToken();
  const response = await fetchCredential({ teamId, csrf, signal, fetcher }, token);
  if (signal?.aborted) {
    throw new Error("Request cancelled.");
  }
  verifyDashboardSession(response, currentGeneration, context);
  const result: CredentialResult = (await response.json().catch(() => ({}))) ?? {};
  if (!response.ok) {
    rejectCredential(response, result, { signal, testing, currentGeneration }, context);
  }
  if (signal?.aborted || context.getGeneration() !== currentGeneration) {
    throw new Error("Request cancelled.");
  }
  if (teamId === undefined && Array.isArray(result.teams)) {
    context.accept({ ...result, teams: result.teams });
  }
  return result;
}

function rejectCredential(
  response: Response,
  result: CredentialResult,
  { signal, testing, currentGeneration }: { signal?: AbortSignal; testing: boolean; currentGeneration: number },
  context: RequestContext,
): never {
  if (
    !signal?.aborted &&
    context.getGeneration() === currentGeneration &&
    response.status === 422 &&
    ["credential_expired", "credential_rejected", "credential_invalid", "credential_missing"].includes(
      result.code ?? "",
    )
  ) {
    // A failed initial test stays in the form; a rejected existing
    // connection asks for replacement. An open prompt remains open.
    context.invalidate(!testing || context.hasPrompt());
  }
  throw new Error(
    result.error ||
      (response.status === 429 ? "Wait before refreshing APA data." : "Unable to retrieve APA data. Try again later."),
  );
}

function fetchCredential({ teamId, csrf, signal, fetcher = globalThis.fetch }: CredentialOptions, token: string) {
  return fetcher(teamId === undefined ? "/api/temporary-connection" : "/api/temporary-connection/roster", {
    method: "POST",
    credentials: "same-origin",
    cache: "no-store",
    signal,
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      "X-CSRF-Token": csrf || "",
    },
    body: JSON.stringify({
      confirmed: true,
      ...(token ? { temporary_token: token } : {}),
      ...(teamId === undefined ? {} : { roster: { team_id: teamId } }),
    }),
  });
}

function verifyDashboardSession(response: Response, currentGeneration: number, context: RequestContext) {
  if (response.status === 401) {
    if (context.getGeneration() === currentGeneration) {
      context.invalidate(false);
    }
    throw new Error("Your dashboard session expired. Sign in again.");
  }
}
