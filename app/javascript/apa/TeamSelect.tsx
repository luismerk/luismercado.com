import type { NamedTeam } from "../types/apa.ts";
export default function TeamSelect({
  id,
  teams,
  selectedId,
  onChange,
  label = "Team",
}: {
  id: string;
  teams: readonly (NamedTeam & { in_latest_sync?: boolean })[];
  selectedId: string;
  onChange: (id: string) => void;
  label?: string;
}) {
  const groups = [
    { label: "Returned in latest sync", teams: teams.filter((team) => team.in_latest_sync) },
    { label: "Previously synchronized", teams: teams.filter((team) => !team.in_latest_sync) },
  ];
  return (
    <div className="apa-roster-form apa-team-picker">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={selectedId} onChange={(event) => onChange(event.target.value)}>
        {groups
          .filter((group) => group.teams.length)
          .map((group) => (
            <optgroup key={group.label} label={group.label}>
              {group.teams.map((team) => (
                <option key={team.external_id} value={team.external_id}>
                  {team.name} · #{team.external_id}
                </option>
              ))}
            </optgroup>
          ))}
      </select>
    </div>
  );
}
