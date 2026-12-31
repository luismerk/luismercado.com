module Apa
  # Resolve current roster ratings separately from match-time observations.
  class CurrentPlayerSkillLevels
    def initialize(teams:)
      current = teams.reject { |team| team['in_latest_sync'] == false }
      @own_levels = levels_by_alias(current)
      @opponent_levels = levels_by_alias(current.flat_map do |team|
        (team['opponent_rosters'] || {}).values.select do |roster|
          roster['synced_at'].present? && roster['synced_at'] == team['last_seen_at']
        end
      end)
    end

    def resolve(alias_id, historical_level:)
      levels = @own_levels.fetch(alias_id.to_s) { @opponent_levels[alias_id.to_s] }
      if levels&.one?
        { skill_level: levels.first, skill_level_source: 'roster' }
      elsif historical_level
        { skill_level: historical_level, skill_level_source: 'history' }
      else
        { skill_level: nil, skill_level_source: 'unknown' }
      end
    end

    private

    def levels_by_alias(rosters)
      rosters.flat_map { |roster| Array(roster['players']) }
             .select { |player| player['alias_external_id'].present? }
             .group_by { |player| player['alias_external_id'].to_s }
             .transform_values do |players|
               players.filter_map do |player|
                 level = player['skill_level']
                 level if level.is_a?(Integer) && (1..9).cover?(level)
               end.uniq
             end
    end
  end
end
