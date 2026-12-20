module Apa
  class PracticeGame < ApplicationRecord
    belongs_to :practice_match, inverse_of: :practice_games
    normalizes :player_name, :opponent_name, with: ->(name) { name.strip }
    validates :player_name, :opponent_name, presence: true, length: { maximum: 80 }, format: { without: /[[:cntrl:]]/ }
    validates :game_number, numericality: { only_integer: true, greater_than: 0 }
    validates :winner, inclusion: { in: %w[player opponent] }
    validate :valid_point_order
    validates(*PracticeMatch::COUNTERS, numericality: { only_integer: true, in: 0..10_000 })
    private

    def valid_point_order
      if practice_match.nine_ball?
        ending = winner == "player" ? "11" : "22"
        errors.add(:point_order, "must contain at most eight regular balls and end with the winner's two 9-ball points") unless point_order.match?(/\A[12]{0,8}#{ending}\z/)
      elsif point_order.present?
        errors.add(:point_order, "must be empty for 8-ball")
      end
    end
  end
end
