module Apa
  class HistoryTeamMatch < ApplicationRecord
    self.table_name = 'apa_history_team_matches'

    belongs_to :session, class_name: 'Apa::HistorySession'
    belongs_to :home_team, class_name: 'Apa::HistoryTeam'
    belongs_to :away_team, class_name: 'Apa::HistoryTeam'
    scope :without_byes, lambda {
      bye_ids = HistoryTeam.where('LOWER(TRIM(name)) = ?', 'bye').select(:id)
      where.not(home_team_id: bye_ids).where.not(away_team_id: bye_ids)
    }

    scope :without_forfeit_exclusions, -> { where(scores_failure: nil).or(where.not(scores_failure: 'forfeits_only')) }

    def bye?
      [home_team, away_team].compact.any? { |team| team.name.to_s.strip.casecmp?('bye') }
    end

    validates :external_id, presence: true, uniqueness: { scope: :session_id }
    validates :week, :home_points, :away_points, numericality: { only_integer: true, greater_than_or_equal_to: 0 },
                                                 allow_nil: true
    validate do
      if home_team && away_team && (home_team == away_team || [
        home_team.session_id, away_team.session_id
      ].any? do |id|
        id != session_id
      end)
        errors.add(:base,
                   'Teams must be distinct and belong to the match session')
      end
    end
  end
end
