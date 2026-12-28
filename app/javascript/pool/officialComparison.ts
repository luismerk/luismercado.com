import type { PracticeMatch } from "../types/practice.ts";
import { isInteger } from "../types/apa.ts";

import { practiceStatistics } from "../apa/practiceStatistics.ts";

export const comparisonMatches = <T extends PracticeMatch>(matches: readonly T[]) =>
  matches.filter(
    (match) =>
      match.game_type === "eight_ball" &&
      match.player_race_to != null &&
      match.opponent_race_to != null &&
      (match.classification || "practice") === "practice" &&
      match.finished &&
      (match.winner === "player" || match.winner === "opponent") &&
      !match.mixed_players,
  );

export const comparisonStats = (matches: readonly PracticeMatch[], player: string) =>
  practiceStatistics(comparisonMatches(matches), player);
export const comparisonPercent = (wins: number | null | undefined, total: number | null | undefined) =>
  isInteger(wins) && isInteger(total) && total > 0 ? ((100 * wins) / total).toFixed(1) + "%" : "—";
