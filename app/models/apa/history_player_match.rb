module Apa
  class HistoryPlayerMatch < ApplicationRecord
    self.table_name = 'apa_history_player_matches'

    belongs_to :team_match, class_name: 'Apa::HistoryTeamMatch'
    belongs_to :home_membership, class_name: 'Apa::HistoryMembership'
    belongs_to :away_membership, class_name: 'Apa::HistoryMembership'
    validates :position, inclusion: { in: 1..5 }, uniqueness: { scope: :team_match_id }
    validates :home_skill_level, :away_skill_level, inclusion: { in: [0, *(2..7)] }
    validates :home_points, :away_points, inclusion: { in: 0..3 }
    validates :home_racks, :away_racks, numericality: { only_integer: true, greater_than_or_equal_to: 0 }
    validates :winner_side, inclusion: { in: %w[home away] }
    validate do
      if %w[home away].include?(winner_side)
        pair = winner_side == 'home' ? [home_points, away_points] : [away_points, home_points]
        errors.add(:base, 'Points must form a legal APA score consistent with the winner') unless [[3, 0], [2, 0],
                                                                                                   [2, 1]].include?(pair)
      end
      if team_match && home_membership && away_membership
        unless home_membership.team_id == team_match.home_team_id && away_membership.team_id == team_match.away_team_id
          errors.add(:base,
                     'Memberships must match their respective teams')
        end
        errors.add(:base, 'Players must be distinct') if home_membership.player_id == away_membership.player_id
      end
    end
  end
end
