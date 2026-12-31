module Apa
  class PlayerStatSnapshot < ApplicationRecord
    belongs_to :team_stat_snapshot
    belongs_to :team_player

    validates :skill_level, inclusion: { in: 2..7 }, allow_nil: true
    validates :matches_played, :matches_won, numericality: { only_integer: true, in: 0..10_000 }, allow_nil: true
    validate :consistent_match_counts
    validate :same_team

    private

    def consistent_match_counts
      return if matches_played.nil? && matches_won.nil?

      return unless matches_played.nil? || matches_won.nil? || matches_won > matches_played

      errors.add(:base, 'Match counts must both be present and wins cannot exceed matches played.')
    end

    def same_team
      return unless team_player && team_stat_snapshot && team_player.team_id != team_stat_snapshot.team_id

      errors.add(:base, 'Player must belong to the snapshot team.')
    end
  end
end
