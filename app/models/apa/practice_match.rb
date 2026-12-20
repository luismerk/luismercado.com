module Apa
  class PracticeMatch < ApplicationRecord
    COUNTERS = %i[innings player_defensive_shots opponent_defensive_shots].freeze
    belongs_to :user
    has_many :practice_games, -> { order(:game_number) }, dependent: :destroy, inverse_of: :practice_match

    PLAYER_NAMES = %w[player_name opponent_name].freeze
    DEFAULT_PLAYER = "Me".freeze

    normalizes :player_name, :opponent_name, with: ->(name) { name.strip }
    validates :player_name, :opponent_name, presence: true, length: { maximum: 80 }, format: { without: /[[:cntrl:]]/ }
    validates :played_on, presence: true
    validates :player_race_to, :opponent_race_to, numericality: { only_integer: true, in: 1..99 }, allow_nil: true
    validates(*COUNTERS, numericality: { only_integer: true, in: 0..10_000 })
    validate :valid_race

    def open_ended?
      player_race_to.nil?
    end

    def scores
      games = practice_games.to_a
      { player: games.count { |game| game.winner == "player" }, opponent: games.count { |game| game.winner == "opponent" } }
    end

    def race_winner
      return if open_ended?
      score = scores
      return "player" if score[:player] >= player_race_to
      "opponent" if score[:opponent] >= opponent_race_to
    end

    def finished?
      manually_finished? || race_winner.present?
    end

    def mixed_players?
      practice_games.to_a.map { |game| [game.player_name.downcase, game.opponent_name.downcase] }.uniq.length > 1
    end

    def winner
      return unless finished?
      return if open_ended? && mixed_players?
      return race_winner unless open_ended?
      score = scores
      return "tie" if score[:player] == score[:opponent]
      score[:player] > score[:opponent] ? "player" : "opponent"
    end

    def draft_empty?
      COUNTERS.all? { |key| self[key].zero? }
    end

    # A fixed race cannot contain games after either target was reached.
    def valid_game_sequence?
      return true if open_ended?
      return false if mixed_players?
      counts = Hash.new(0)
      practice_games.to_a.each_with_index.all? do |game, index|
        counts[game.winner] += 1
        index == practice_games.size - 1 ||
          (counts["player"] < player_race_to && counts["opponent"] < opponent_race_to)
      end
    end

    private

    def valid_race
      if player_race_to.nil? != opponent_race_to.nil?
        errors.add(:base, "Set both race targets or neither.")
      elsif manually_finished? && !open_ended?
        errors.add(:base, "Fixed races finish when a target is reached.")
      end
    end
  end
end
