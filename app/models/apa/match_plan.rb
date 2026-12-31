module Apa
  class MatchPlan < ApplicationRecord
    belongs_to :owner, class_name: 'Apa::User', inverse_of: :match_plans
    validates :team_external_id, :match_external_id, format: { with: /\A[1-9][0-9]{0,19}\z/ }
    validates :match_external_id, uniqueness: { scope: %i[owner_id team_external_id] }
    validate :planning_shape

    private

    def planning_shape
      valid_id = ->(id) { id.is_a?(String) && id.match?(/\A[1-9][0-9]{0,19}\z/) }
      unless availability.is_a?(Hash) && availability.size <= 8 && availability.all? do |id, state|
        valid_id.call(id) && %w[available unavailable undecided].include?(state)
      end
        errors.add(:availability, 'contains invalid player selections')
      end
      { required_player_ids: required_player_ids, lineup_player_ids: lineup_player_ids }.each do |attribute, ids|
        unless ids.is_a?(Array) && ids.size <= 5 && ids.uniq == ids && ids.all?(&valid_id)
          errors.add(attribute, 'contains invalid player selections')
        end
      end
    end
  end
end
