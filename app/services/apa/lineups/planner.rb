module Apa
  module Lineups
    # Full five-player open 8-ball combinations only. This does not establish
    # tournament eligibility, handle forfeits, repeats, or rank expected wins.
    class Planner
      PLAYERS_PER_MATCH = 5
      SKILL_LIMIT = 23
      SENIOR_SKILL = 6
      SENIOR_LIMIT = 2
      SKILL_LEVELS = (2..7)
      MAX_ROSTER = 8

      def initialize(players:)
        @players = players.to_a
        raise ArgumentError, 'Unsupported roster size' if @players.size > MAX_ROSTER
      end

      def self.planning_skill(level)
        level.nil? ? 3 : level
      end

      def combinations
        known = @players.select do |player|
          self.class.planning_skill(player.skill_level).is_a?(Integer) && SKILL_LEVELS.cover?(self.class.planning_skill(player.skill_level))
        end
        known.sort_by(&:id).combination(PLAYERS_PER_MATCH).filter_map do |players|
          total = players.sum { |player| self.class.planning_skill(player.skill_level) }
          seniors = players.count { |player| self.class.planning_skill(player.skill_level) >= SENIOR_SKILL }
          next if total > SKILL_LIMIT || seniors > SENIOR_LIMIT

          { player_ids: players.map(&:id), total_skill: total, remaining_skill: SKILL_LIMIT - total, seniors: seniors }
        end.sort_by { |lineup| [-lineup[:total_skill], lineup[:player_ids]] }
      end
    end
  end
end
