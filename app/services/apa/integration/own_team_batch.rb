module Apa
  module Integration
    # Application-owned data contract for a future authorized provider.
    # This is not a description of the APA wire schema. The provider must
    # verify the viewer's memberships and retention scope before calling it.
    # No database writes, network requests, credentials, or raw payloads.
    class OwnTeamBatch
      class Invalid < StandardError; end

      MAX_SESSIONS = 500
      MAX_PLAYER_HISTORY = 5_000
      SESSION_KEYS = %i[team_key session_key name year season role players result].freeze
      PLAYER_KEYS = %i[player_key name skill_level matches_played matches_won].freeze
      HISTORY_KEYS = %i[player_key period_key year season skill_level matches_played matches_won].freeze
      RESULT_KEYS = %i[session_points matches_played matches_won matches_tied division_rank].freeze
      SEASONS = %w[spring summer fall].freeze
      ROLES = %w[captain member].freeze

      # Membership scope uses explicit opaque normalized team/session keys.
      # A provider must not construct membership scope from the records being
      # imported. Player history is scoped to players on verified own rosters.
      def call(sessions:, player_history:, membership_scope:)
        validate_collection!(sessions, MAX_SESSIONS)
        validate_collection!(player_history, MAX_PLAYER_HISTORY)
        validate_collection!(membership_scope, MAX_SESSIONS)
        membership_scope.each do |pair|
          invalid! unless pair.is_a?(Array) && pair.size == 2 && pair.all? { |key| valid_key?(key) }
        end
        unique!(membership_scope)
        allowed = membership_scope.to_h { |pair| [pair, true] }

        player_keys = {}
        sessions.each do |session|
          validate_session!(session)
          invalid! unless allowed[session.values_at(:team_key, :session_key)]
          session[:players].each { |player| player_keys[player[:player_key]] = true }
        end
        unique!(sessions.map { |session| session.values_at(:team_key, :session_key) })

        player_history.each do |row|
          validate_fields!(row, HISTORY_KEYS)
          invalid! unless player_keys[row[:player_key]] && valid_key?(row[:period_key])
          validate_period!(row)
          validate_skill!(row[:skill_level])
          validate_matches!(row, tied: false)
        end
        unique!(player_history.map { |row| row.values_at(:player_key, :period_key) })

        # Results preserve zero vs unknown and avoid summing overlapping
        # cumulative observations across teams or periods. The historical
        # player record deliberately has no unrelated team/opponent identity.
        {
          sessions: sessions.map do |session|
            session.merge(players: session[:players].map do |player|
              player.merge(win_rate: win_rate(player), matches_lost: losses(player))
            end,
                          result: session[:result].merge(win_rate: win_rate(session[:result]),
                                                         matches_lost: losses(session[:result])))
          end,
          player_history: player_history.map { |row| row.merge(win_rate: win_rate(row), matches_lost: losses(row)) }
        }
      end

      private

      def validate_session!(session)
        validate_fields!(session, SESSION_KEYS)
        invalid! unless valid_key?(session[:team_key]) && valid_key?(session[:session_key]) &&
                        valid_text?(session[:name], 120) && (session[:role].nil? || ROLES.include?(session[:role]))
        validate_period!(session)
        validate_collection!(session[:players], 8)
        session[:players].each do |player|
          validate_fields!(player, PLAYER_KEYS)
          invalid! unless valid_key?(player[:player_key]) && valid_text?(player[:name], 120)
          validate_skill!(player[:skill_level])
          validate_matches!(player, tied: false)
        end
        unique!(session[:players].map { |player| player[:player_key] })
        result = session[:result]
        validate_fields!(result, RESULT_KEYS)
        validate_matches!(result, tied: true)
        invalid! unless valid_number?(result[:session_points],
                                      0..100_000) && valid_number?(result[:division_rank], 1..1_000)
      end

      def validate_period!(row)
        invalid! unless row[:year].is_a?(Integer) && (1979..2100).cover?(row[:year]) && SEASONS.include?(row[:season])
      end

      def validate_skill!(skill)
        invalid! unless valid_number?(skill, 2..7)
      end

      def validate_matches!(row, tied:)
        played, won = row.values_at(:matches_played, :matches_won)
        ties = tied ? row[:matches_tied] : nil
        invalid! unless valid_number?(played,
                                      0..10_000) && valid_number?(won, 0..10_000) && valid_number?(ties, 0..10_000)
        invalid! unless (played.nil? && won.nil? && ties.nil?) ||
                        (played && won && won <= played && (ties.nil? || ties <= played - won))
      end

      def win_rate(row)
        played, won = row.values_at(:matches_played, :matches_won)
        (100.0 * won / played).round(1) if played && played.positive? && won
      end

      def losses(row)
        played, won = row.values_at(:matches_played, :matches_won)
        ties = row.fetch(:matches_tied, 0)
        played - won - ties if played && won && ties
      end

      def validate_fields!(row, keys)
        invalid! unless row.is_a?(Hash) && row.size == keys.size && keys.all? { |key| row.key?(key) }
      end

      def validate_collection!(rows, limit)
        invalid! unless rows.is_a?(Array) && rows.length <= limit
      end

      def unique!(values)
        invalid! unless values.uniq.size == values.size
      end

      def valid_key?(key)
        valid_text?(key, 120) && key == key.strip
      end

      def valid_text?(value, limit)
        value.is_a?(String) && value.valid_encoding? && value.strip.length.between?(1,
                                                                                    limit) && !value.match?(/[[:cntrl:]]/)
      end

      def valid_number?(value, range)
        value.nil? || (value.is_a?(Integer) && range.cover?(value))
      end

      def invalid!
        # Never include private values in exception messages.
        raise Invalid, 'Invalid normalized own-team history batch.'
      end
    end
  end
end
