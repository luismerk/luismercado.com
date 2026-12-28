import type { FinishReason, PlayerSide, SavedPracticeMatch, PlayerPair } from "../types/practice";
import { SELF, opponentKey } from "./practiceStatistics";

export const sides = ["player", "opponent"] as const;

export const disciplineChoices = ["eight_ball", "nine_ball"] as const;

export const unitChoices = ["racks", "points"] as const;

export const formatChoices = ["open", "even", "handicap"] as const;

export const classifications = ["practice", "competitive"] as const;

export const nullableSide = (value: string): PlayerSide | null => sides.find((side) => side === value) ?? null;

export const counters = ["innings", "player_defensive_shots", "opponent_defensive_shots"] as const;

export const scratchCounters = ["player_scratches", "opponent_scratches"] as const;

export const finishLabels: Record<FinishReason, string> = {
  eight_made: "8-ball made properly",
  eight_scratch: "Scratch on the 8-ball",
  eight_wrong_pocket: "8-ball in wrong pocket",
  eight_early: "Accidentally made the 8-ball early",
  eight_on_break: "8-ball on the break",
};

export const draftIsEmpty = (match: SavedPracticeMatch) =>
  [...counters, ...scratchCounters].every((key) => (match[key] ?? 0) === 0) &&
  !match.point_order &&
  !match.turn_start &&
  !match.game_started;

export const distinct = (first: string, second: string) =>
  first.trim() && second.trim() && opponentKey(first) !== opponentKey(second);

export const toNames = (first: string, second: string, names: string[], selfName: string): PlayerPair => {
  const canonical = (value: string) => {
    const key = opponentKey(value);
    if ([SELF, selfName].some((name) => opponentKey(name) === key)) {
      return SELF;
    }
    return names.find((name) => opponentKey(name) === key) || value.trim();
  };
  return { player_name: canonical(first), opponent_name: canonical(second) };
};
