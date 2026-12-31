module Apa
  module Rosters
    # Internal 8-ball roster contract, independent of any APA wire format.
    class Snapshot
      class Invalid < StandardError; end

      MAX_PLAYERS = 8
      MAX_NAME_LENGTH = 80
      SKILL_LEVELS = (2..7)

      def initialize(source:, team_name:, players:)
        @source = source
        @team_name = normalize_name(team_name, 'Team name')
        unless players.is_a?(Array) && players.length.between?(1, MAX_PLAYERS)
          raise Invalid, "Enter between 1 and #{MAX_PLAYERS} players for the draft roster."
        end

        @players = players.map.with_index(1) do |player, index|
          unless player.is_a?(Hash) && player.size == 2 && player.key?('name') && player.key?('skill_level')
            raise Invalid, "Player #{index} must include a name and skill level."
          end

          skill_level = player.fetch('skill_level')
          unless skill_level.nil? || (skill_level.is_a?(Integer) && SKILL_LEVELS.cover?(skill_level))
            raise Invalid, "Player #{index} skill level must be 2–7 or unknown."
          end

          { name: normalize_name(player.fetch('name'), "Player #{index} name"), skill_level: skill_level }
        end
      end

      def to_h
        {
          source: @source,
          format: '8-ball',
          team_name: @team_name,
          players: @players.map(&:dup)
        }
      end

      private

      def normalize_name(value, label)
        unless value.is_a?(String) && !value.match?(/[[:cntrl:]]/) &&
               value.strip.length.between?(1, MAX_NAME_LENGTH)
          raise Invalid, "#{label} must be 1–#{MAX_NAME_LENGTH} characters, without control characters."
        end

        value.strip
      end
    end
  end
end
