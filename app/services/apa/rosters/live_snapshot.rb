module Apa
  module Rosters
    # Read-only projection for live team display, not a lineup/draft contract.
    class LiveSnapshot
      MAX_PLAYERS = 8
      MAX_NAME_LENGTH = 120

      def initialize(source:, team_name:, fallback_team_name:, rows:)
        @source = source
        @team_name = display_name(team_name) || display_name(fallback_team_name) || "Team name unavailable"
        @players = rows.map do |row|
          {
            name: display_name(row["displayName"]) || "Name unavailable",
            skill_level: display_skill_level(row["skillLevel"])
          }
        end
      end

      def to_h
        {
          source: @source,
          format: "8-ball",
          team_name: @team_name,
          players: @players.map(&:dup)
        }
      end

      private

      def display_name(value)
        return unless value.is_a?(String) && !value.match?(/[[:cntrl:]]/) &&
          value.strip.length.between?(1, MAX_NAME_LENGTH)

        value.strip
      end

      def display_skill_level(value)
        # Accept exact numeric strings as well as JSON integers. Retain
        # reported levels 1–9 for display only, even outside 8-ball's range.
        value = value.strip.to_i if value.is_a?(String) && value.strip.match?(/\A[1-9]\z/)
        value if value.is_a?(Integer) && (1..9).cover?(value)
      end
    end
  end
end
