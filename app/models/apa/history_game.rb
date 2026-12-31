module Apa
  class HistoryGame < ApplicationRecord
    self.table_name = 'apa_history_games'

    belongs_to :player_match, class_name: 'Apa::HistoryPlayerMatch'
    validates :number, numericality: { only_integer: true, greater_than: 0 }, uniqueness: { scope: :player_match_id }
    validates :winner_side, :breaker_side, inclusion: { in: %w[home away] }, allow_nil: true
    validates :innings, :home_defenses, :away_defenses,
              numericality: { only_integer: true, greater_than_or_equal_to: 0 }, allow_nil: true
  end
end
