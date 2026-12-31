module Apa
  module Rosters
    # Read-only projection for live team display, not a lineup/draft contract.
    class LiveSnapshot
      MAX_PLAYERS = 8
      MAX_NAME_LENGTH = 120

      def initialize(source:, team_name:, fallback_team_name:, rows:, include_player_stats: false)
        @source = source
        @team_name = display_name(team_name) || display_name(fallback_team_name) || 'Team name unavailable'
        @players = rows.map do |row|
          player = {
            name: display_name(row['displayName']) || 'Name unavailable',
            skill_level: display_skill_level(row['skillLevel'])
          }
          id = row['id']
          if (id.is_a?(Integer) || id.is_a?(String)) && id.to_s.match?(/\A[1-9][0-9]{0,19}\z/)
            player[:external_id] = id.to_s
          end
          alias_id = row['alias'].is_a?(Hash) ? row['alias']['id'] : nil
          if (alias_id.is_a?(Integer) || alias_id.is_a?(String)) && alias_id.to_s.match?(/\A[1-9][0-9]{0,19}\z/)
            player[:alias_external_id] = alias_id.to_s
          end
          player
        end
        ids = @players.filter_map { |player| player[:external_id] }
        if ids.uniq.length != ids.length
          raise TemporaryConnection::UnexpectedResponse, 'APA returned duplicate roster player identifiers.'
        end

        return unless include_player_stats

        @player_statistics = rows.zip(@players).map do |row, player|
          player.merge(match_counts(row))
        end
      end

      def to_h
        result = {
          source: @source,
          format: '8-ball',
          team_name: @team_name,
          players: @players.map(&:dup)
        }
        result[:player_statistics] = @player_statistics.map(&:dup) if @player_statistics
        result
      end

      private

      def match_counts(row)
        unless row.key?('matchesPlayed') && row.key?('matchesWon')
          raise TemporaryConnection::UnexpectedResponse, 'APA returned incomplete player match statistics.'
        end

        played = row['matchesPlayed']
        won = row['matchesWon']
        unless (played.nil? && won.nil?) || (played.is_a?(Integer) && won.is_a?(Integer) && played.between?(0,
                                                                                                            10_000) && won.between?(
                                                                                                              0, played
                                                                                                            ))
          raise TemporaryConnection::UnexpectedResponse, 'APA returned invalid player match statistics.'
        end

        { matches_played: played, matches_won: won }
      end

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
