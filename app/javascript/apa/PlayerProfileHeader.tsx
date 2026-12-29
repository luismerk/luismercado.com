import type { PlayerProfile } from "../types/apaAnalytics.ts";

export default function PlayerProfileHeader({ profile }: { profile: PlayerProfile }) {
  const historicalLevel = profile.scores.find(
    (row) => Number.isInteger(row.skill_level) && (row.skill_level ?? 0) >= 2 && (row.skill_level ?? 0) <= 7,
  )?.skill_level;
  const fallbackLevel = historicalLevel ?? profile.scores.find((row) => row.skill_level === 0)?.skill_level;
  const level = profile.skill_level === undefined ? fallbackLevel : profile.skill_level;
  let levelSource =
    profile.skill_level_source === "roster"
      ? "Latest synchronized roster skill level"
      : "Last recorded match skill level";
  if (level == null) {
    levelSource = "Skill level unavailable";
  }
  const teams = [...new Set(profile.memberships.map((row) => row.team_name))];
  return (
    <header className="apa-team-title">
      <h1>{profile.name}</h1>
      <div className="apa-profile-overview">
        <span className="apa-profile-level">{level == null ? "SL —" : "SL " + level}</span>
        <div>
          <strong>{teams.join(" · ") || "No imported memberships"}</strong>
          <p className="apa-muted">
            {levelSource} · APA alias {profile.alias_external_id}
          </p>
        </div>
      </div>
      <p className="apa-muted">Imported results only. Missing history is not a loss.</p>
    </header>
  );
}
