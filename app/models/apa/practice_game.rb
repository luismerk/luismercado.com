module Apa
  class PracticeGame < ApplicationRecord
    belongs_to :practice_match, inverse_of: :practice_games
    validates :game_number, numericality: { only_integer: true, greater_than: 0 }
    validates :winner, inclusion: { in: %w[player opponent] }
    validates(*PracticeMatch::COUNTERS, numericality: { only_integer: true, in: 0..10_000 })
  end
end
