module Apa
  class PracticeGame < ApplicationRecord
    FINISH_REASONS = %w[eight_made eight_scratch eight_wrong_pocket eight_early eight_on_break].freeze

    belongs_to :practice_match, inverse_of: :practice_games
    normalizes :player_name, :opponent_name, with: ->(name) { name.strip }
    validates :player_name, :opponent_name, presence: true, length: { maximum: 80 }, format: { without: /[[:cntrl:]]/ }
    validates :game_number, numericality: { only_integer: true, greater_than: 0 }
    validates :winner, inclusion: { in: %w[player opponent] }
    validates :breaker, inclusion: { in: %w[player opponent] }, allow_nil: true
    validate :valid_point_order
    validates(*PracticeMatch::COUNTERS, numericality: { only_integer: true, in: 0..10_000 })
    validates(*PracticeMatch::SCRATCH_COUNTERS, numericality: { only_integer: true, in: 0..10_000 }, allow_nil: true)
    validates :finish_reason, inclusion: { in: FINISH_REASONS }, allow_nil: true
    validate :valid_finish
    validate :valid_scratches

    private

    def valid_finish
      return unless practice_match&.nine_ball? && finish_reason.present?

      errors.add(:finish_reason, 'is only available in 8-ball')
    end

    def valid_scratches
      if player_scratches.nil? != opponent_scratches.nil?
        errors.add(:base, 'Record scratch counts for both players or neither.')
      elsif player_scratches.present? && finish_reason == 'eight_scratch'
        loser_scratches = winner == 'player' ? opponent_scratches : player_scratches
        errors.add(:base, "Include the losing player's final scratch in their total.") if loser_scratches < 1
      end
    end

    def valid_point_order
      if practice_match.nine_ball?
        ending = winner == 'player' ? '11' : '22'
        unless point_order.match?(/\A[12]{0,8}#{ending}\z/)
          errors.add(:point_order,
                     "must contain at most eight regular balls and end with the winner's two 9-ball points")
        end
      elsif point_order.present?
        errors.add(:point_order, 'must be empty for 8-ball')
      end
    end
  end
end
