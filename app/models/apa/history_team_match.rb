module Apa
  class HistoryTeamMatch < ApplicationRecord
    self.table_name = "apa_history_team_matches"

    belongs_to :session, class_name: "Apa::HistorySession"
    belongs_to :home_team, class_name: "Apa::HistoryTeam"
    belongs_to :away_team, class_name: "Apa::HistoryTeam"
    validates :external_id, presence: true, uniqueness: { scope: :session_id }
    validates :week, :home_points, :away_points, numericality: { only_integer: true, greater_than_or_equal_to: 0 }, allow_nil: true
    validate do
      errors.add(:base, "Teams must be distinct and belong to the match session") if home_team && away_team && (home_team == away_team || [home_team.session_id, away_team.session_id].any? { |id| id != session_id })
    end
  end
end
