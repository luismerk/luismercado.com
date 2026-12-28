import type { ScoreObservation, ExternalId } from "../types/apa.ts";

export type DrilldownSelection =
  | { kind: "wins" | "losses" | "points" }
  | { kind: "skill" | "opponentSkill"; value: number }
  | { kind: "opponent"; value: ExternalId };

export type ProfileDrill = (DrilldownSelection | { kind: "all" }) & { label: string };
export type ProfileDrillHandler = (
  ...args:
    | [kind: "wins" | "losses" | "points" | "all", label: string]
    | [kind: "skill" | "opponentSkill", label: string, value: number]
    | [kind: "opponent", label: string, value: string]
) => void;

export function drilldownRows<T extends ScoreObservation>(
  rows: T[],
  selection: DrilldownSelection | { kind: "all" } | null | undefined,
) {
  if (!selection) {
    return rows;
  }
  switch (selection.kind) {
    case "wins":
      return rows.filter((row) => row.won === true);
    case "losses":
      return rows.filter((row) => row.won !== true);
    case "points":
      return rows.filter((row) => Number.isInteger(row.points));
    case "skill":
      return rows.filter((row) => row.skill_level === selection.value);
    case "opponentSkill":
      return rows.filter((row) => row.opponent_skill_level === selection.value);
    case "opponent":
      return rows.filter((row) => row.opponent_alias_external_id === selection.value);
    default:
      return rows;
  }
}
