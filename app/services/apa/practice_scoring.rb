module Apa
  class PracticeScoring
    class Invalid < StandardError; end
    class Conflict < StandardError; end

    NAMES = PracticeMatch::PLAYER_NAMES
    METADATA = (NAMES + %w[played_on player_race_to opponent_race_to]).freeze
    COUNTERS = PracticeMatch::COUNTERS.map(&:to_s).freeze

    def self.names(input)
      invalid!("Enter both player names.") unless input.is_a?(Hash) && input.keys.sort == NAMES.sort
      invalid!("Enter valid player names.") unless input.values.all? { |name| name.is_a?(String) && name.strip.length.between?(1, 80) && !name.match?(/[[:cntrl:]]/) }
      names = input.transform_values(&:strip)
      invalid!("Choose two different players.") if names["player_name"].casecmp?(names["opponent_name"])
      names
    end

    def self.metadata(input, default_player: PracticeMatch::DEFAULT_PLAYER)
      # Keep older clients compatible while their cached page is replaced.
      input = input.merge("player_name" => default_player) if input.is_a?(Hash) && !input.key?("player_name")
      invalid!("Enter both names, date and race targets.") unless input.is_a?(Hash) && input.keys.sort == METADATA.sort
      players = names(input.slice(*NAMES))
      date, player, opponent = input.values_at("played_on", "player_race_to", "opponent_race_to")
      invalid!("Enter a valid date.") unless date.is_a?(String) && date.match?(/\A\d{4}-\d{2}-\d{2}\z/)
      parsed = Date.iso8601(date)
      invalid!("Enter a valid date.") unless parsed.year.between?(1900, 9999)
      unless (player.nil? && opponent.nil?) || [player, opponent].all? { |value| value.is_a?(Integer) && value.between?(1, 99) }
        invalid!("Set both race targets to 1–99 or leave both empty.")
      end
      input.merge(players).merge("played_on" => parsed)
    rescue Date::Error
      invalid!("Enter a valid date.")
    end

    def self.invalid!(message)
      raise Invalid, message
    end

    def initialize(match)
      @match = match
    end

    def apply!(input)
      @match.with_lock do
        raise Conflict, "Match changed elsewhere. Reload and try again." unless input["revision"].is_a?(Integer) && input["revision"] == @match.revision
        action = input["action"]
        data = input.except("revision", "action")
        case action
        when "count"
          require_active!
          self.class.invalid!("Invalid counter change.") unless data.keys.sort == %w[counter delta] && COUNTERS.include?(data["counter"]) && [-1, 1].include?(data["delta"]) && data["delta"].is_a?(Integer)
          counter = data["counter"]
          @match[counter] += data["delta"]
        when "win"
          require_active!
          validate_winner!(data, %w[winner])
          @match.practice_games.create!(@match.attributes.slice(*COUNTERS, *NAMES).merge("winner" => data["winner"], "game_number" => @match.practice_games.size + 1))
          @match.assign_attributes(COUNTERS.index_with(0))
        when "change_players"
          require_active!
          self.class.invalid!("Player changes are allowed only in open-ended sessions.") unless @match.open_ended?
          self.class.invalid!("Change players between games, or clear the current game counters first.") unless @match.draft_empty?
          @match.assign_attributes(self.class.names(data))
        when "finish"
          require_active!
          empty_payload!(data)
          self.class.invalid!("Finish the current game or clear its counters first.") unless @match.open_ended? && @match.practice_games.exists? && @match.draft_empty?
          @match.manually_finished = true
        when "reopen"
          empty_payload!(data)
          self.class.invalid!("Only manually ended matches can be reopened.") unless @match.manually_finished?
          @match.manually_finished = false
        when "undo"
          empty_payload!(data)
          self.class.invalid!("Clear current game counters before undoing the last game.") unless @match.draft_empty?
          game = @match.practice_games.last
          self.class.invalid!("No game to undo.") unless game
          @match.assign_attributes(game.attributes.slice(*COUNTERS, *NAMES))
          game.destroy!
          @match.manually_finished = false
        when "edit_game"
          game_fields = COUNTERS + %w[winner game_id]
          # Names are optional for legacy editing clients, but must be provided together.
          editing_names = data.keys.intersect?(NAMES)
          validate_winner!(data, editing_names ? game_fields + NAMES : game_fields)
          self.class.invalid!("Invalid game.") unless data["game_id"].is_a?(Integer)
          self.class.invalid!("Enter whole-number counts from 0 to 10,000.") unless COUNTERS.all? { |key| data[key].is_a?(Integer) && data[key].between?(0, 10_000) }
          attributes = data.except("game_id")
          attributes.merge!(self.class.names(data.slice(*NAMES))) if editing_names
          game = @match.practice_games.find(data["game_id"])
          if editing_names && !@match.open_ended? && NAMES.any? { |name| game[name] != attributes[name] }
            self.class.invalid!("Players cannot be changed in fixed-race games.")
          end
          game.update!(attributes)
        when "edit_match"
          metadata = self.class.metadata(data, default_player: @match.player_name)
          if NAMES.any? { |name| @match[name] != metadata[name] } && !@match.draft_empty?
            self.class.invalid!("Clear the current game counters before changing players.")
          end
          if @match.practice_games.exists? && (!@match.open_ended? || metadata["player_race_to"].present?) &&
              NAMES.any? { |name| @match[name] != metadata[name] }
            self.class.invalid!("Players cannot be changed in a fixed race after games have been recorded.")
          end
          @match.assign_attributes(metadata)
          @match.manually_finished = false unless @match.open_ended?
        when "delete"
          empty_payload!(data)
          @match.destroy!
          next
        else
          self.class.invalid!("Unknown practice action.")
        end
        @match.practice_games.reset
        if !@match.open_ended? && @match.practice_games.any? { |game| NAMES.any? { |name| !game[name].casecmp?(@match[name]) } }
          self.class.invalid!("A fixed race must have the same two players in the same slots for every game.")
        end
        self.class.invalid!("A race cannot continue after either player reaches the target.") unless @match.valid_game_sequence?
        self.class.invalid!("Clear the current game counters before completing the match.") if @match.finished? && !@match.draft_empty?
        @match.revision += 1
        @match.save!
      end
    end

    private

    def require_active!
      self.class.invalid!("This match is finished.") if @match.finished?
    end

    def empty_payload!(data)
      self.class.invalid!("Unexpected practice fields.") unless data.empty?
    end

    def validate_winner!(data, keys)
      self.class.invalid!("Select a valid winner.") unless data.keys.sort == keys.sort && %w[player opponent].include?(data["winner"])
    end
  end
end
