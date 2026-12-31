module Apa
  class SessionDivisionEvidence
    def initialize(owner:)
      @owner = owner
    end

    def call(teams:)
      sessions = HistorySession.where(owner: @owner).index_by(&:external_id)
      teams.each_with_object({}) do |team, result|
        season = sessions[team['session_external_id'].to_s]
        next unless season

        divisions = season.division_recovery_state.fetch('division_memberships', {})
        matches = divisions.select { |_id, ids| ids.include?(team['external_id'].to_s) }
        next unless matches.size == 1

        division_id, ids = matches.first
        result[team['external_id']] = evidence(season, division_id, ids)
      end
    end

    private

    def evidence(season, division_id, ids)
      teams = HistoryTeam.where(owner: @owner, session: season, external_id: ids).order(:external_id).to_a
      matches = HistoryTeamMatch.where(session: season, home_team_id: teams.map(&:id), away_team_id: teams.map(&:id))
                                .without_byes.includes(:home_team, :away_team).order(:week, :external_id)
      {
        division_external_id: division_id,
        membership_complete: teams.size == ids.size,
        expected_team_count: ids.size,
        teams: teams.map do |team|
          { external_id: team.external_id, name: team.name, schedule_imported: team.schedule_imported_at.present? }
        end,
        matches: matches.map { |match| serialize_match(match) }
      }
    end

    def serialize_match(match)
      {
        external_id: match.external_id, week: match.week, starts_at: match.starts_at,
        home: { external_id: match.home_team.external_id, name: match.home_team.name },
        away: { external_id: match.away_team.external_id, name: match.away_team.name },
        scores: { home: match.home_points, away: match.away_points }
      }
    end
  end
end
