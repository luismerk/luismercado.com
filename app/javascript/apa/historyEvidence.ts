import type { SnapshotTeam, RosterPlayer, EvidenceMap, MatchEvidence, ExternalId } from "../types/apa.ts";

// Only join verified aliases; never infer identity from names.
export function crossSessionEvidence<T extends RosterPlayer>(
  teams: readonly Pick<SnapshotTeam, "players" | "opponent_rosters" | "match_score_history">[],
  players: readonly T[],
  normalizedHistory: EvidenceMap = {},
) {
  const aliases = new Map<ExternalId | null | undefined, ExternalId>();
  const ambiguous = new Set<ExternalId | null | undefined>();
  for (const team of teams) {
    for (const player of [
      ...(team.players || []),
      ...Object.values(team.opponent_rosters || {}).flatMap((roster) => roster.players || []),
    ]) {
      if (!player.external_id || !player.alias_external_id) {
        continue;
      }
      const old = aliases.get(player.external_id);
      if (old && old !== player.alias_external_id) {
        ambiguous.add(player.external_id);
      }
      aliases.set(player.external_id, player.alias_external_id);
    }
  }
  const matches = new Map<ExternalId, MatchEvidence>();
  for (const team of teams) {
    for (const [id, entry] of Object.entries(team.match_score_history || {})) {
      for (const [playerId, aliasId] of Object.entries(entry.player_aliases || {})) {
        const old = aliases.get(playerId);
        if (old && old !== aliasId) {
          ambiguous.add(playerId);
        }
        aliases.set(playerId, aliasId);
      }
      if (!matches.has(id) || Array.isArray(entry.scores)) {
        matches.set(id, entry);
      }
    }
  }
  for (const [id, entry] of Object.entries(normalizedHistory || {})) {
    const previous = matches.get(id);
    const normalized = entry.scores || [];
    const positions = new Set(normalized.map((score) => score.match_position));
    const retained = (previous?.scores || []).filter((score) => !positions.has(score.match_position));
    matches.set(id, { ...previous, ...entry, scores: [...retained, ...normalized] });
  }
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
