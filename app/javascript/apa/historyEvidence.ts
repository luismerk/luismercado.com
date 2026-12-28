import type { SnapshotTeam, RosterPlayer, EvidenceMap, MatchEvidence, ExternalId } from "../types/apa.ts";

// Only join verified aliases; never infer identity from names.
export function crossSessionEvidence<T extends RosterPlayer>(
  teams: readonly Pick<SnapshotTeam, "players" | "opponent_rosters" | "match_score_history">[],
  players: readonly T[],
  normalizedHistory: EvidenceMap = {},
) {
  const { aliases, ambiguous, matches } = collectEvidence(teams, normalizedHistory);
  const scores = [...matches.values()].flatMap((entry) => entry.scores || []);
  const entries = players
    .filter((player): player is T & { external_id: ExternalId } => Boolean(player.external_id))
    .map((player) => {
      const alias = player.alias_external_id || aliases.get(player.external_id);
      const seen = new Set();
      const observations = scores.filter((score) => {
        const id = score.player_external_id;
        const same =
          id === player.external_id ||
          (alias &&
            !ambiguous.has(id) &&
            !ambiguous.has(player.external_id) &&
            (score.alias_external_id || aliases.get(id)) === alias);
        if (!same || seen.has(score.external_id)) {
          return false;
        }
        seen.add(score.external_id);
        return true;
      });
      return { player, history: observations.length ? { scores: observations, status: "complete" } : undefined };
    });
  return { entries, matchEntries: [...matches.values()] };
}

function collectEvidence(
  teams: readonly Pick<SnapshotTeam, "players" | "opponent_rosters" | "match_score_history">[],
  normalizedHistory: EvidenceMap,
) {
  const aliases = new Map<ExternalId | null | undefined, ExternalId>();
  const ambiguous = new Set<ExternalId | null | undefined>();
  function recordAlias(id: ExternalId, alias: ExternalId) {
    const old = aliases.get(id);
    if (old && old !== alias) {
      ambiguous.add(id);
    }
    aliases.set(id, alias);
  }
  for (const team of teams) {
    for (const player of [
      ...(team.players || []),
      ...Object.values(team.opponent_rosters || {}).flatMap((roster) => roster.players || []),
    ]) {
      if (player.external_id && player.alias_external_id) {
        recordAlias(player.external_id, player.alias_external_id);
      }
    }
  }
  const matches = new Map<ExternalId, MatchEvidence>();
  for (const team of teams) {
    for (const [id, entry] of Object.entries(team.match_score_history || {})) {
      Object.entries(entry.player_aliases || {}).forEach(([playerId, aliasId]) => recordAlias(playerId, aliasId));
      if (!matches.has(id) || Array.isArray(entry.scores)) {
        matches.set(id, entry);
      }
    }
  }
  mergeNormalizedEvidence(matches, normalizedHistory);
  return { aliases, ambiguous, matches };
}

function mergeNormalizedEvidence(matches: Map<ExternalId, MatchEvidence>, normalizedHistory: EvidenceMap) {
  for (const [id, entry] of Object.entries(normalizedHistory || {})) {
    const previous = matches.get(id);
    const normalized = entry.scores || [];
    const positions = new Set(normalized.map((score) => score.match_position));
    const retained = (previous?.scores || []).filter((score) => !positions.has(score.match_position));
    matches.set(id, { ...previous, ...entry, scores: [...retained, ...normalized] });
  }
}
