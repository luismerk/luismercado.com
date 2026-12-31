module Apa
  class PracticeScoring
    class Invalid < StandardError; end
    class Conflict < StandardError; end

    NAMES = PracticeMatch::PLAYER_NAMES
    METADATA = (NAMES + %w[played_on player_race_to opponent_race_to game_type race_unit track_scratches
                           classification]).freeze
    COUNTERS = PracticeMatch::COUNTERS.map(&:to_s).freeze
    SCRATCHES = PracticeMatch::SCRATCH_COUNTERS.map(&:to_s).freeze
    LIVE_COUNTERS = (COUNTERS + SCRATCHES).freeze

    def self.names(input)
      invalid!('Enter both player names.') unless input.is_a?(Hash) && input.keys.sort == NAMES.sort
      invalid!('Enter valid player names.') unless input.values.all? do |name|
        name.is_a?(String) && name.strip.length.between?(1, 80) && !name.match?(/[[:cntrl:]]/)
      end
      names = input.transform_values(&:strip)
      invalid!('Choose two different players.') if names['player_name'].casecmp?(names['opponent_name'])
      names
    end

    def self.metadata(input, default_player: PracticeMatch::DEFAULT_PLAYER, default_type: 'eight_ball',
                      default_unit: 'racks', default_scratches: false, default_classification: 'practice')
      # Keep older clients compatible while their cached page is replaced.
      input = input.merge('player_name' => default_player) if input.is_a?(Hash) && !input.key?('player_name')
      if input.is_a?(Hash)
        input = input.reverse_merge('game_type' => default_type, 'race_unit' => default_unit,
                                    'track_scratches' => default_scratches, 'classification' => default_classification)
      end
      invalid!('Enter both names, date and race targets.') unless input.is_a?(Hash) && input.keys.sort == METADATA.sort
      players = names(input.slice(*NAMES))
      date, player, opponent = input.values_at('played_on', 'player_race_to', 'opponent_race_to')
      invalid!('Enter a valid date.') unless date.is_a?(String) && date.match?(/\A\d{4}-\d{2}-\d{2}\z/)
      parsed = Date.iso8601(date)
      invalid!('Enter a valid date.') unless parsed.year.between?(1900, 9999)
      unless (player.nil? && opponent.nil?) || [player, opponent].all? do |value|
        value.is_a?(Integer) && value.between?(1, 99)
      end
        invalid!('Set both race targets to 1–99 or leave both empty.')
      end
      game_type, unit = input.values_at('game_type', 'race_unit')
      invalid!('Choose a valid game and scoring format.') unless (game_type == 'eight_ball' && unit == 'racks') || (game_type == 'nine_ball' && %w[
        racks points
      ].include?(unit))
      invalid!('Choose a valid match classification.') unless %w[practice competitive].include?(input['classification'])
      invalid!('Choose whether to track scratches.') unless [true, false].include?(input['track_scratches'])
      input.merge(players).merge('played_on' => parsed)
    rescue Date::Error
      invalid!('Enter a valid date.')
    end

    def self.invalid!(message)
      raise Invalid, message
    end

    def initialize(match)
      @match = match
    end

    def apply!(input)
      @match.with_lock do
        unless input['revision'].is_a?(Integer) && input['revision'] == @match.revision
          raise Conflict,
                'Match changed elsewhere. Reload and try again.'
        end

        action = input['action']
        data = input.except('revision', 'action')
        case action
        when 'record_lag'
          require_active!
          unless @match.draft_empty? && !@match.practice_games.exists?
            self.class.invalid!('Record the lag before the first rack.')
          end
          self.class.invalid!('Choose either player or leave the lag unknown.') unless data.keys == ['side'] && [nil,
                                                                                                                 'player', 'opponent'].include?(data['side'])
          @match.lag_winner_name = data['side'] && @match["#{data['side']}_name"]
        when 'choose_breaker'
          require_active!
          self.class.invalid!('Choose the breaker before recording any scoring.') unless @match.draft_empty?
          self.class.invalid!('The previous game winner breaks when still playing.') if @match.automatic_breaker
          self.class.invalid!('Choose either player or leave the breaker unspecified.') unless data.keys == ['breaker'] && [
            nil, 'player', 'opponent'
          ].include?(data['breaker'])
          @match.breaker_override = data['breaker']
        when 'start_game'
          require_active!
          empty_payload!(data)
          self.class.invalid!('Game already started.') if @match.game_started?
          self.class.invalid!('Choose the breaker first.') unless @match.current_breaker
          @match.breaker_override = @match.current_breaker
          @match.game_started = true
        when 'cancel_game'
          require_started!
          empty_payload!(data)
          unless @match.scoring_empty?
            self.class.invalid!('Clear scoring and undo shooting turns before canceling the game.')
          end
          @match.game_started = false
        when 'end_turn'
          require_started!
          self.class.invalid!('Choose a valid shooter.') unless data.keys == ['side'] && %w[player
                                                                                            opponent].include?(data['side'])
          if @match.current_shooter && @match.current_shooter != data['side']
            self.class.invalid!("It is the other player's turn.")
          end
          @match.breaker_override = @match.current_breaker if @match.draft_empty?
          record_turn!(data['side'], 'end_turn')
          advance_turn!(data['side'])
        when 'undo_turn'
          require_started!
          empty_payload!(data)
          self.class.invalid!('No shooting turn to undo.') unless @match.turn_start
          @match.turn_durations = @match.turn_durations.reject do |turn|
            turn['index'] == (@match.innings * 2) + (@match.half_inning? ? 1 : 0) - 1
          end
          if @match.half_inning?
            @match.half_inning = false
            @match.turn_start = nil if @match.innings.zero?
          else
            self.class.invalid!('No completed inning to undo.') if @match.innings.zero?
            @match.innings -= 1
            @match.half_inning = true
          end
        when 'count'
          require_started!
          self.class.invalid!('Invalid counter change.') unless data.keys.sort == %w[counter
                                                                                     delta] && LIVE_COUNTERS.include?(data['counter']) && [
                                                                                       -1, 1
                                                                                     ].include?(data['delta']) && data['delta'].is_a?(Integer)
          counter = data['counter']
          if SCRATCHES.include?(counter) && !@match.track_scratches?
            self.class.invalid!('Scratch tracking is disabled for this match.')
          end
          @match.breaker_override = @match.current_breaker if @match.draft_empty?
          side = counter.split('_').first
          ends_turn = data['delta'] == 1 && (SCRATCHES.include?(counter) || counter.end_with?('_defensive_shots'))
          self.class.invalid!('It is the other player’s turn.') if ends_turn && !(@match.current_shooter == side)
          @match[counter] += data['delta']
          if ends_turn
            record_turn!(side, SCRATCHES.include?(counter) ? 'scratch' : 'defense')
            advance_turn!(side)
          end
        when 'point'
          require_started!
          self.class.invalid!('Ball points are available only in 9-ball.') unless @match.nine_ball?
          self.class.invalid!('Invalid point change.') unless data.keys.sort == %w[delta
                                                                                   side] && %w[player
                                                                                               opponent].include?(data['side']) && [
                                                                                                 -1, 1
                                                                                               ].include?(data['delta']) && data['delta'].is_a?(Integer)
          @match.breaker_override = @match.current_breaker if @match.draft_empty?
          digit = data['side'] == 'player' ? '1' : '2'
          if data['delta'] == 1
            if @match.point_order.length >= 8
              self.class.invalid!('All eight regular balls have been recorded. Record the 9-ball to finish the rack.')
            end
            @match.point_order += digit
          else
            index = @match.point_order.rindex(digit)
            self.class.invalid!('No regular point to remove.') unless index
            @match.point_order = @match.point_order.dup.tap { |order| order.slice!(index) }
          end
        when 'win'
          require_started!
          validate_winner!(data, data.key?('finish_reason') ? %w[winner finish_reason] : %w[winner])
          reason = data['finish_reason']
          validate_finish_reason!(reason)
          scratches = @match.track_scratches? ? @match.attributes.slice(*SCRATCHES) : SCRATCHES.index_with(nil)
          scratches[loser_scratch_key(data['winner'])] += 1 if @match.track_scratches? && reason == 'eight_scratch'
          order = if @match.nine_ball?
                    @match.point_order + (data['winner'] == 'player' ? '11' : '22')
                  else
                    ''
                  end
          breaker = @match.current_breaker
          record_turn!(@match.current_shooter, reason || 'rack_end')
          @match.practice_games.create!(@match.attributes.slice(*COUNTERS, *NAMES).merge(scratches).merge(
                                          'winner' => data['winner'], 'game_number' => @match.practice_games.size + 1, 'point_order' => order, 'finish_reason' => reason, 'breaker' => breaker, 'turn_start' => @match.turn_start, 'half_inning' => @match.half_inning, 'turn_durations' => @match.turn_durations
                                        ))
          @match.turn_durations = []
          @match.breaker_override = nil
          @match.turn_start = nil
          @match.half_inning = false
          @match.game_started = false
          @match.assign_attributes(LIVE_COUNTERS.index_with(0))
          @match.point_order = ''
        when 'change_players'
          require_active!
          self.class.invalid!('Player changes are allowed only in open-ended sessions.') unless @match.open_ended?
          unless @match.draft_empty?
            self.class.invalid!('Change players between games, or clear the current game counters first.')
          end
          assign_metadata(self.class.names(data))
        when 'finish'
          require_active!
          empty_payload!(data)
          unless @match.open_ended? && @match.practice_games.exists? && @match.draft_empty?
            self.class.invalid!('Finish the current game or clear its counters first.')
          end
          @match.manually_finished = true
        when 'reopen'
          empty_payload!(data)
          self.class.invalid!('Only manually ended matches can be reopened.') unless @match.manually_finished?
          @match.manually_finished = false
        when 'undo'
          empty_payload!(data)
          self.class.invalid!('Clear current game counters before undoing the last game.') unless @match.draft_empty?
          game = @match.practice_games.last
          self.class.invalid!('No game to undo.') unless game
          @match.assign_attributes(game.attributes.slice(*COUNTERS, *NAMES))
          @match.breaker_override = game.breaker
          @match.turn_durations = game.turn_durations.reject do |turn|
            turn['index'] == (game.innings * 2) + (game.half_inning? ? 1 : 0)
          end
          @match.turn_start = game.turn_start
          @match.half_inning = game.half_inning
          @match.game_started = true
          @match.track_scratches = !game.player_scratches.nil?
          @match.assign_attributes(@match.track_scratches? ? game.attributes.slice(*SCRATCHES) : SCRATCHES.index_with(0))
          # Restore the state before the final shot so recording it again doesn't double count.
          if @match.track_scratches? && game.finish_reason == 'eight_scratch'
            @match[loser_scratch_key(game.winner)] -= 1
          end
          @match.point_order = @match.nine_ball? ? game.point_order[0...-2] : ''
          game.destroy!
          @match.manually_finished = false
        when 'edit_game'
          game_fields = COUNTERS + %w[winner game_id]
          game_fields += ['point_order'] if @match.nine_ball?
          game_fields += SCRATCHES if data.keys.intersect?(SCRATCHES)
          game_fields += ['finish_reason'] if data.key?('finish_reason')
          game_fields += ['breaker'] if data.key?('breaker')
          # Names are optional for legacy editing clients, but must be provided together.
          editing_names = data.keys.intersect?(NAMES)
          validate_winner!(data, editing_names ? game_fields + NAMES : game_fields)
          self.class.invalid!('Invalid game.') unless data['game_id'].is_a?(Integer)
          self.class.invalid!('Enter whole-number counts from 0 to 10,000.') unless COUNTERS.all? do |key|
            data[key].is_a?(Integer) && data[key].between?(0, 10_000)
          end
          validate_finish_reason!(data['finish_reason']) if data.key?('finish_reason')
          if data.keys.intersect?(SCRATCHES)
            values = data.values_at(*SCRATCHES)
            self.class.invalid!('Enter both scratch counts (0 to 10,000) or leave both unknown.') unless values.all?(&:nil?) || values.all? do |value|
              value.is_a?(Integer) && value.between?(0, 10_000)
            end
          end
          self.class.invalid!('Choose a valid breaker.') if data.key?('breaker') && ![nil, 'player',
                                                                                      'opponent'].include?(data['breaker'])
          attributes = data.except('game_id')
          attributes.merge!(self.class.names(data.slice(*NAMES))) if editing_names
          game = @match.practice_games.find(data['game_id'])
          if editing_names && !@match.open_ended? && NAMES.any? { |name| game[name] != attributes[name] }
            self.class.invalid!('Players cannot be changed in fixed-race games.')
          end
          if @match.nine_ball?
            order = attributes['point_order']
            unless order.is_a?(String) && order.match?(/\A[12]{0,8}\z/)
              self.class.invalid!('Record at most eight regular balls in scoring order.')
            end
            attributes['point_order'] = order + (data['winner'] == 'player' ? '11' : '22')
          end
          # Do not rewrite actual historical breakers when correcting earlier outcomes.
          # A future rack with no scoring uses the corrected last winner.
          if @match.draft_empty? && game.id == @match.practice_games.last.id && @match.breaker_override == @match.automatic_breaker
            @match.breaker_override = nil
          end
          attributes['turn_durations'] = [] if attributes.any? { |key, value| game[key] != value }
          game.update!(attributes)
        when 'edit_match'
          metadata = self.class.metadata(data, default_player: @match.player_name, default_type: @match.game_type,
                                               default_unit: @match.race_unit, default_scratches: @match.track_scratches?, default_classification: @match.classification)
          if metadata['track_scratches'] != @match.track_scratches? && !@match.draft_empty?
            self.class.invalid!('Change scratch tracking between games, or clear the current game counters first.')
          end
          if metadata['game_type'] != @match.game_type && (@match.practice_games.exists? || !@match.draft_empty?)
            self.class.invalid!('Choose the game type before recording any scoring.')
          end
          if NAMES.any? { |name| @match[name] != metadata[name] } && !@match.draft_empty?
            self.class.invalid!('Clear the current game counters before changing players.')
          end
          if @match.practice_games.exists? && (!@match.open_ended? || metadata['player_race_to'].present?) &&
             NAMES.any? { |name| @match[name] != metadata[name] }
            self.class.invalid!('Players cannot be changed in a fixed race after games have been recorded.')
          end
          assign_metadata(metadata)
          @match.manually_finished = false unless @match.open_ended?
        when 'delete'
          empty_payload!(data)
          @match.destroy!
          next
        else
          self.class.invalid!('Unknown practice action.')
        end
        if !@match.game_started?
          @match.current_turn_started_at = nil
        elsif %w[start_game end_turn undo_turn undo].include?(action) || (action == 'count' && ends_turn)
          @match.current_turn_started_at = Time.current
        end
        @match.practice_games.reset
        if %w[count
              point].include?(action) && @match.draft_empty? && @match.breaker_override == @match.automatic_breaker
          @match.breaker_override = nil
        end
        if !@match.open_ended? && @match.practice_games.any? do |game|
          NAMES.any? do |name|
            !game[name].casecmp?(@match[name])
          end
        end
          self.class.invalid!('A fixed race must have the same two players in the same slots for every game.')
        end
        unless @match.valid_game_sequence?
          self.class.invalid!('A race cannot continue after either player reaches the target.')
        end
        if @match.finished? && !@match.draft_empty?
          self.class.invalid!('Clear the current game counters before completing the match.')
        end
        @match.revision += 1
        @match.save!
      end
    end

    private

    def record_turn!(side, reason)
      return unless side && @match.current_turn_started_at

      elapsed = Time.current - @match.current_turn_started_at
      return if elapsed.negative?

      @match.turn_durations = @match.turn_durations + [{
        'side' => side, 'seconds' => elapsed.round(3), 'reason' => reason,
        'index' => (@match.innings * 2) + (@match.half_inning? ? 1 : 0)
      }]
    end

    def advance_turn!(side)
      @match.turn_start ||= @match.current_breaker || side
      @match.innings += 1 if @match.half_inning?
      @match.half_inning = !@match.half_inning?
    end

    def assign_metadata(metadata)
      changing_names = NAMES.any? { |key| metadata.key?(key) && !@match[key].casecmp?(metadata[key]) }
      if changing_names
        # The previous winner will be re-evaluated in the new lineup. A manual
        # selection is specific to the old lineup and must be chosen again.
        @match.breaker_override = nil
        @match.lag_winner_name = nil unless @match.practice_games.exists?
      end
      @match.assign_attributes(metadata)
    end

    def loser_scratch_key(winner)
      winner == 'player' ? 'opponent_scratches' : 'player_scratches'
    end

    def validate_finish_reason!(reason)
      return if reason.nil?

      return if !@match.nine_ball? && PracticeGame::FINISH_REASONS.include?(reason)

      self.class.invalid!('Select a valid 8-ball finish reason.')
    end

    def require_started!
      require_active!
      self.class.invalid!('Start the game before recording scoring.') unless @match.game_started?
    end

    def require_active!
      self.class.invalid!('This match is finished.') if @match.finished?
    end

    def empty_payload!(data)
      self.class.invalid!('Unexpected practice fields.') unless data.empty?
    end

    def validate_winner!(data, keys)
      self.class.invalid!('Select a valid winner.') unless data.keys.sort == keys.sort && %w[player
                                                                                             opponent].include?(data['winner'])
    end
  end
end
