import { practiceStatistics } from "../apa/practiceStatistics.js";

export const comparisonMatches = matches => matches.filter(match =>
  match.game_type === "eight_ball" && match.player_race_to != null &&
  match.opponent_race_to != null && (match.classification || "practice") === "practice" &&
  match.finished && ["player", "opponent"].includes(match.winner) && !match.mixed_players
);

export const comparisonStats = (matches, player) => practiceStatistics(comparisonMatches(matches), player);
export const comparisonPercent = (wins, total) => Number.isInteger(wins) && Number.isInteger(total) && total > 0 ? (100 * wins / total).toFixed(1) + "%" : "—";
