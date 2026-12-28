import type { SnapshotTeam, ScheduleMatch, ScheduleSide, EvidenceMap, ScoreObservation } from "../types/apa.ts";
import { isInteger, timestamp } from "../types/apa.ts";

type ScoredMatch = ScheduleMatch & { home: ScheduleSide; away: ScheduleSide; scores: { home: number; away: number } };

export function matchOutcome(points: number, against: number): "W" | "L" | "T" {
  if (points > against) {
    return "W";
  }
  return points < against ? "L" : "T";
}

export function dashboardResults(team: Pick<SnapshotTeam, "external_id" | "schedule">) {
  const id = team.external_id;
  const matches = (team.schedule?.matches || []).filter(
    (match): match is ScoredMatch =>
      match.status === "COMPLETED" &&
      match.scored === true &&
      [match.scores?.home, match.scores?.away].every((n) => isInteger(n) && n >= 0) &&
      Boolean(match.home && match.away && (match.home.external_id === id || match.away.external_id === id)),
  );
  return matches
    .map((match) => {
      const home = match.home.external_id === id;
      const points = match.scores[home ? "home" : "away"];
      const against = match.scores[home ? "away" : "home"];
      return {
        ...match,
        points,
        against,
        opponent: (home ? match.away : match.home).name,
        outcome: matchOutcome(points, against),
      };
    })
    .sort((a, b) => (timestamp(b.starts_at) || 0) - (timestamp(a.starts_at) || 0));
}

export function dashboardContributions(
  team: Pick<SnapshotTeam, "external_id" | "players">,
  evidence: EvidenceMap | null | undefined,
) {
  const rows = Object.values(evidence || {})
    .flatMap((group) => group.scores || [])
    .filter(
      (row): row is ScoreObservation & { points: number; won: boolean } =>
        row.team_external_id === team.external_id &&
        Boolean(row.alias_external_id) &&
        typeof row.won === "boolean" &&
        isInteger(row.points) &&
        row.points >= 0 &&
        row.points <= 3,
    );
  return (team.players || []).map((player) => {
    const unique = new Map(
      rows
        .filter((row) => player.alias_external_id && row.alias_external_id === player.alias_external_id)
        .map((row) => [row.external_id, row]),
    );
    const results = [...unique.values()].sort((a, b) => (timestamp(b.starts_at) || 0) - (timestamp(a.starts_at) || 0));
    return {
      ...player,
      played: results.length,
      wins: results.filter((row) => row.won).length,
      points: results.reduce((sum, row) => sum + row.points, 0),
      form: results.slice(0, 5).map((row) => (row.won ? "W" : "L")),
    };
  });
}
