import type { SnapshotTeam, EvidenceMap, RosterPlayer, ScoreObservation } from "../types/apa.ts";
import type { ModelConfiguration } from "./matchupBacktest.ts";
import { timestamp } from "../types/apa.ts";

import { crossSessionEvidence } from "./historyEvidence.ts";
import { backtestMatchups } from "./matchupBacktest.ts";

// Evaluate verified imported player IDs, with a stable perspective order.
export function evaluateSnapshot(
  teams: readonly SnapshotTeam[],
  normalizedHistory: EvidenceMap,
  configurations?: ModelConfiguration[],
  frozenCutoff?: number | null,
  evaluationIds?: ReadonlySet<string>,
) {
  const players = new Map<string, Pick<RosterPlayer, "external_id">>();
  for (const team of teams) {
    for (const player of team.players || []) {
      if (player.external_id) {
        players.set(player.external_id, player);
      }
    }
  }
  const evidence = crossSessionEvidence(teams, [], normalizedHistory);
  for (const entry of evidence.matchEntries) {
    for (const row of entry.scores || []) {
      if (row.player_external_id && !players.has(row.player_external_id)) {
        players.set(row.player_external_id, { external_id: row.player_external_id });
      }
    }
  }
  // Group normalized perspectives by verified alias across all memberships.
  const grouped = new Map<string, Map<string, ScoreObservation>>();
  for (const entry of evidence.matchEntries) {
    for (const row of entry.scores || []) {
      const identity = row.alias_external_id
        ? JSON.stringify(["alias", row.alias_external_id])
        : JSON.stringify(["membership", row.player_external_id]);
      if (!row.player_external_id) {
        continue;
      }
      const group = grouped.get(identity) ?? new Map<string, ScoreObservation>();
      group.set(row.external_id, row);
      grouped.set(identity, group);
    }
  }
  const entries = [...grouped].map(([identity, rows]) => ({
    player: { external_id: identity },
    history: { scores: [...rows.values()] },
  }));
  const histories = entries
    .sort((a, b) => String(a.player.external_id).localeCompare(String(b.player.external_id)))
    .map(({ history }) => ({
      rows: (history?.scores || [])
        .filter((row) => !(timestamp(row.starts_at) >= Date.now()))
        .sort((a, b) => String(a.external_id).localeCompare(String(b.external_id))),
    }));
  const dates = [
    ...new Set(histories.flatMap((h) => h.rows.map((row) => timestamp(row.starts_at))).filter(Number.isFinite)),
  ].sort((a, b) => a - b);
  if (dates.length < 2) {
    return null;
  }
  const splitAt = frozenCutoff ?? dates[Math.min(dates.length - 1, Math.max(1, Math.floor(dates.length * 0.8)))];
  return {
    ...backtestMatchups(histories, { splitAt, configurations, evaluationIds }),
    playerHistories: histories.filter((h) => h.rows.length).length,
  };
}
