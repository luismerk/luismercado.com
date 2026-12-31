module Apa
  class PracticeMatch < ApplicationRecord
    COUNTERS = %i[innings player_defensive_shots opponent_defensive_shots].freeze
    SCRATCH_COUNTERS = %i[player_scratches opponent_scratches].freeze
    LIVE_COUNTERS = (COUNTERS + SCRATCH_COUNTERS).freeze
    belongs_to :user
    has_many :practice_games, -> { order(:game_number) }, dependent: :destroy, inverse_of: :practice_match

    PLAYER_NAMES = %w[player_name opponent_name].freeze
    DEFAULT_PLAYER = 'Me'.freeze

    normalizes :player_name, :opponent_name, with: ->(name) { name.strip }
    validates :player_name, :opponent_name, presence: true, length: { maximum: 80 }, format: { without: /[[:cntrl:]]/ }
    validates :played_on, presence: true
    validates :classification, inclusion: { in: %w[practice competitive] }
    validates :game_type, inclusion: { in: %w[eight_ball nine_ball] }
    validates :race_unit, inclusion: { in: %w[racks points] }
    validates :point_order, format: { with: /\A[12]{0,8}\z/ }
    validate :valid_discipline
    validates :player_race_to, :opponent_race_to, numericality: { only_integer: true, in: 1..99 }, allow_nil: true
    validates(*LIVE_COUNTERS, numericality: { only_integer: true, in: 0..10_000 })
    validate :valid_race
    validate :valid_scratches
    validates :breaker_override, inclusion: { in: %w[player opponent] }, allow_nil: true

    def open_ended?
      player_race_to.nil?
    end

    def nine_ball?
      game_type == 'nine_ball'
    end

    # Match by player identity, not scorecard slot, because open sessions can rotate.
    def automatic_breaker
      last_game = practice_games.to_a.last
      return unless last_game

      name = last_game.winner == 'player' ? last_game.player_name : last_game.opponent_name
      return 'player' if player_name.casecmp?(name)

      'opponent' if opponent_name.casecmp?(name)
    end

    def current_breaker
      breaker_override || automatic_breaker
    end

    def current_shooter
      first = turn_start || current_breaker
      return first unless half_inning?

      first == 'player' ? 'opponent' : 'player'
    end

    def points
      order = practice_games.to_a.map(&:point_order).join
      { player: order.count('1'), opponent: order.count('2') }
    end

    def race_scores
      race_unit == 'points' ? points : scores
    end

    def scores
      games = practice_games.to_a
      { player: games.count { |game| game.winner == 'player' }, opponent: games.count do |game|
        game.winner == 'opponent'
      end }
    end

    def race_winner
      return if open_ended?

      if race_unit == 'points'
        counts = Hash.new(0)
        practice_games.to_a.each do |game|
          game.point_order.each_char do |digit|
            counts[digit] += 1
            return 'player' if digit == '1' && counts[digit] >= player_race_to
            return 'opponent' if digit == '2' && counts[digit] >= opponent_race_to
          end
        end
        return
      end
      score = scores
      return 'player' if score[:player] >= player_race_to

      'opponent' if score[:opponent] >= opponent_race_to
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

      score = race_scores
      return 'tie' if score[:player] == score[:opponent]

      score[:player] > score[:opponent] ? 'player' : 'opponent'
    end

    def draft_empty?
      !game_started? && scoring_empty?
    end

    def scoring_empty?
      LIVE_COUNTERS.all? { |key| self[key].zero? } && point_order.empty? && turn_start.nil?
    end

    # A fixed race cannot contain games after either target was reached.
    def valid_game_sequence?
      return true if open_ended?
      return false if mixed_players?

      counts = Hash.new(0)
      practice_games.to_a.each_with_index.all? do |game, index|
        if race_unit == 'points'
          counts['player'] += game.point_order.count('1')
          counts['opponent'] += game.point_order.count('2')
        else
          counts[game.winner] += 1
        end
        index == practice_games.size - 1 ||
          (counts['player'] < player_race_to && counts['opponent'] < opponent_race_to)
      end
    end

    private

    def valid_scratches
      return unless !track_scratches? && SCRATCH_COUNTERS.any? { |key| self[key].positive? }

      errors.add(:base, 'Enable scratch tracking before entering scratches.')
    end

    def valid_discipline
      return unless !nine_ball? && (race_unit != 'racks' || point_order.present?)

      errors.add(:base, '8-ball uses rack scoring only.')
    end

    def valid_race
      if player_race_to.nil? != opponent_race_to.nil?
        errors.add(:base, 'Set both race targets or neither.')
      elsif manually_finished? && !open_ended?
        errors.add(:base, 'Fixed races finish when a target is reached.')
      end
    end
  end
end
