module Apa
  class DataCoverage
    def initialize(owner:)
      @owner = owner
    end

    def call
      sessions = HistorySession.where(owner: @owner)
      teams = HistoryTeam.where(owner: @owner).includes(:session)
      matches = HistoryTeamMatch.where(session_id: sessions.select(:id))
      eligible = matches.without_byes.where('starts_at <= ? OR (home_points IS NOT NULL AND away_points IS NOT NULL)',
                                            Time.current)
      excluded = eligible.where(scores_imported_at: nil, scores_failure: 'forfeits_only')
      eligible = eligible.without_forfeit_exclusions.or(eligible.where.not(scores_imported_at: nil))
      pending = eligible.where(scores_imported_at: nil)
      counts = HistoryPlayerMatch.where(team_match_id: matches.select(:id)).group(:team_match_id).count
      session_totals = eligible.group(:session_id).count
      session_imported = eligible.where.not(scores_imported_at: nil).group(:session_id).count
      session_failed = pending.where.not(scores_failure: nil).group(:session_id).count
      {
        player_coverage: PlayerHistoryCoverage.new(owner: @owner).call,
        forfeit_only_matches: excluded.count,
        bye_matches: matches.count - matches.without_byes.count,
        eligible_matches: eligible.count,
        imported_matches: eligible.where.not(scores_imported_at: nil).count,
        pending_matches: pending.count,
        partial_matches: eligible.where.not(scores_imported_at: nil).count { |match| counts.fetch(match.id, 0) < 5 },
        sessions: sessions.order(:year, :id).map do |session|
          { id: session.external_id, name: session.name,
            eligible: session_totals.fetch(session.id, 0), imported: session_imported.fetch(session.id, 0), failed: session_failed.fetch(session.id, 0) }
        end,
        missing_schedules: teams.where.not(membership_discovered_at: nil).where(schedule_imported_at: nil).map do |team|
          { id: team.external_id, name: team.name, session: team.session.name }
        end,
        partial_details: eligible.where.not(scores_imported_at: nil).includes(:home_team, :away_team, :session).order(
          starts_at: :desc, id: :desc
        ).select do |match|
          counts.fetch(match.id, 0) < 5
        end.first(100).map do |match|
          {
            id: match.external_id, home: match.home_team.name, away: match.away_team.name, session: match.session.name,
            starts_at: match.starts_at, imported_positions: counts.fetch(match.id, 0), failure: match.scores_failure, attempted_at: match.scores_attempted_at
          }
        end,
        unresolved_matches: pending.includes(:home_team, :away_team, :session).order(starts_at: :desc,
                                                                                     id: :desc).limit(100).map do |match|
          {
            id: match.external_id, home: match.home_team.name, away: match.away_team.name, session: match.session.name,
            starts_at: match.starts_at, failure: match.scores_failure, attempted_at: match.scores_attempted_at
          }
        end
      }
    end
  end
end
