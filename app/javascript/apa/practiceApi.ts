import type { PracticeMetadata, PracticeUpdate, PracticePreferenceResponse } from "../types/practice";

export const api = "/api/practice-matches";

export async function request<T extends object>(
  path = api,
  method = "GET",
  data?: PracticeMetadata | PracticeUpdate | PracticePreferenceResponse,
  signal?: AbortSignal,
): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (data) {
    headers["Content-Type"] = "application/json";
    headers["X-CSRF-Token"] = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content || "";
  }
  const response = await fetch(path, {
    method,
    headers,
    credentials: "same-origin",
    cache: "no-store",
    signal,
    body: data ? JSON.stringify(data) : undefined,
  });
  // Rails response contracts are typed here; JSON is not schema-validated.
  const body: T & { error?: string } = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(body.error || "Unable to save or load practice data. Reload and try again.");
  }
  return body;
}
