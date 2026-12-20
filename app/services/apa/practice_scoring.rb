module Apa
  class PracticeScoring
    class Invalid < StandardError; end
    class Conflict < StandardError; end

    METADATA = %w[opponent_name played_on player_race_to opponent_race_to].freeze
    COUNTERS = PracticeMatch::COUNTERS.map(&:to_s).freeze

    def self.metadata(input)
      invalid!("Enter a name, date and race targets.") unless input.is_a?(Hash) && input.keys.sort == METADATA.sort
      name, date, player, opponent = input.values_at(*METADATA)
      invalid!("Enter a valid opponent name.") unless name.is_a?(String) && name.strip.length.between?(1, 80) && !name.match?(/[[:cntrl:]]/)
      invalid!("Enter a valid date.") unless date.is_a?(String) && date.match?(/\A\d{4}-\d{2}-\d{2}\z/)
      parsed = Date.iso8601(date)
      invalid!("Enter a valid date.") unless parsed.year.between?(1900, 9999)
      unless (player.nil? && opponent.nil?) || [player, opponent].all? { |value| value.is_a?(Integer) && value.between?(1, 99) }
        invalid!("Set both race targets to 1–99 or leave both empty.")
      end
      input.merge("played_on" => parsed)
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
          @match.practice_games.create!(@match.attributes.slice(*COUNTERS).merge("winner" => data["winner"], "game_number" => @match.practice_games.size + 1))
          @match.assign_attributes(COUNTERS.index_with(0))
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
          @match.assign_attributes(game.attributes.slice(*COUNTERS))
          game.destroy!
          @match.manually_finished = false
        when "edit_game"
          validate_winner!(data, COUNTERS + %w[winner game_id])
          self.class.invalid!("Invalid game.") unless data["game_id"].is_a?(Integer)
          self.class.invalid!("Enter whole-number counts from 0 to 10,000.") unless COUNTERS.all? { |key| data[key].is_a?(Integer) && data[key].between?(0, 10_000) }
          @match.practice_games.find(data["game_id"]).update!(data.except("game_id"))
        when "edit_match"
          @match.assign_attributes(self.class.metadata(data))
          @match.manually_finished = false unless @match.open_ended?
        when "delete"
          empty_payload!(data)
          @match.destroy!
          next
        else
          self.class.invalid!("Unknown practice action.")
        end
        @match.practice_games.reset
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
