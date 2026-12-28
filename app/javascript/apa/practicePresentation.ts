import type { PracticeMatch, SavedPracticeMatch, SavedPracticeGame, PlayerSide } from "../types/practice";
import { opponentKey, SELF, participants, playerNames } from "./practiceStatistics";

export const choice = <const T extends string>(value: string, choices: readonly T[], fallback: T): T =>
  choices.find((item) => item === value) ?? fallback;

export const number = (value: number | null | undefined, suffix = "") =>
  value == null ? "—" : value.toFixed(1) + suffix;

export const displayName = (name: string, selfName: string) =>
  opponentKey(name) === opponentKey(SELF) ? selfName : name;

export const matchTitle = (match: PracticeMatch, selfName: string) =>
  participants(match)
    .map((name) => displayName(name, selfName))
    .join(" · ");

export const localDate = () => {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

export const disciplineLabel = (match: Pick<PracticeMatch, "game_type">) =>
  match.game_type === "nine_ball" ? "9-ball" : "8-ball";

export const raceLabel = (match: SavedPracticeMatch) => {
  const race =
    match.player_race_to == null ? "Open-ended" : "Race " + match.player_race_to + "–" + match.opponent_race_to;
  const unit = match.game_type === "nine_ball" ? " (" + match.race_unit + ")" : "";
  return disciplineLabel(match) + " · " + race + unit;
};

export const resultScore = (match: SavedPracticeMatch) =>
  match.race_unit === "points"
    ? match.points.player + "–" + match.points.opponent + " pts"
    : match.scores.player + "–" + match.scores.opponent;

export const breakerLabel = (
  game: Pick<SavedPracticeGame, "breaker" | "player_name" | "opponent_name">,
  selfName: string,
) => {
  if (!game.breaker) {
    return "—";
  }
  const name = game.breaker === "player" ? game.player_name : game.opponent_name;
  return displayName(name, selfName);
};

export const winnerLabel = (
  game: Pick<SavedPracticeGame, "player_name" | "opponent_name"> & { winner: PlayerSide | null },
  match: SavedPracticeMatch,
  selfName: string,
) => displayName(playerNames(match, game)[game.winner === "player" ? 0 : 1], selfName);

export const titleFor = (match: SavedPracticeMatch, selfName: string) => {
  if (!match.finished) {
    return "In progress";
  }
  if (match.mixed_players) {
    return "Session ended";
  }
  if (match.winner === "tie") {
    return "Tie";
  }
  return winnerLabel({ ...match.games[0], winner: match.winner }, match, selfName) + " won";
};

export const matchSummary = (match: SavedPracticeMatch, selfName: string) => {
  const classification = match.classification === "competitive" ? "Competitive" : "Practice";
  return `${match.played_on} · ${raceLabel(match)} · ${classification} · ${titleFor(match, selfName)}`;
};
