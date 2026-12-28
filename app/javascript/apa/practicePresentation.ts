import type { PracticeMatch } from "../types/practice";
import { opponentKey, SELF, participants } from "./practiceStatistics";

export const choice = <const T extends string,>(value: string, choices: readonly T[], fallback: T): T => choices.find(item => item === value) ?? fallback;

export const number = (value: number | null | undefined, suffix = "") => value == null ? "—" : value.toFixed(1) + suffix;

export const displayName = (name: string, selfName: string) => opponentKey(name) === opponentKey(SELF) ? selfName : name;

export const matchTitle = (match: PracticeMatch, selfName: string) => participants(match).map(name => displayName(name, selfName)).join(" · ");

export const localDate = () => {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
