module Apa
  class TeamSessionResult < ApplicationRecord
    SEASONS = %w[spring summer fall].freeze
    belongs_to :team

    validates :year, numericality: { only_integer: true, in: 1979..2100 }
    validates :season, inclusion: { in: SEASONS }, uniqueness: { scope: %i[team_id year] }
    validates :session_points, numericality: { only_integer: true, in: 0..100_000 }, allow_nil: true
    validates :matches_played, :matches_won, :matches_tied, numericality: { only_integer: true, in: 0..10_000 },
                                                            allow_nil: true
    validates :division_rank, numericality: { only_integer: true, in: 1..1000 }, allow_nil: true
    validate :consistent_counts
    validate :has_result

    def win_rate
      (100.0 * matches_won / matches_played).round(1) if matches_played && matches_played.positive? && matches_won
    end

    def matches_lost
      matches_played - matches_won - matches_tied if matches_played && matches_won && matches_tied
    end

    private

    def consistent_counts
      return if [matches_played, matches_won, matches_tied].all?(&:nil?)

      unless matches_played && matches_won && matches_won <= matches_played && (!matches_tied || matches_tied <= matches_played - matches_won)
        errors.add(:base, 'Supply played and won together; wins and ties cannot exceed played.')
      end
    end

    def has_result
      errors.add(:base, 'Enter at least one result.') if [session_points, matches_played, division_rank].all?(&:nil?)
    end
  end
end
