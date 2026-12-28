import type { OfficialComparisonResponse, PracticeListResponse } from "../types/practice.ts";

// The Rails controllers own these response contracts. JSON parsing occurs
// here, not in React state; this is static typing, not schema validation.
async function read<T>(url: string, signal: AbortSignal, failure: string): Promise<T> {
  const response = await fetch(url, { headers: { Accept: "application/json" }, signal });
  if (!response.ok) {
    throw new Error(failure);
  }
  return response.json();
}

export function readPracticeMatches(signal: AbortSignal, failure: string): Promise<PracticeListResponse> {
  return read<PracticeListResponse>("/api/practice-matches", signal, failure);
}

export function readOfficialComparison(signal: AbortSignal): Promise<OfficialComparisonResponse> {
  return read<OfficialComparisonResponse>("/api/official-comparison", signal, "Unable to load comparison.");
}
