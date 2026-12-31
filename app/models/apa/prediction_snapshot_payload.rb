module Apa
  # Validates the stored joint distribution without changing or rerunning the predictor.
  class PredictionSnapshotPayload
    INDIVIDUAL_SCORES = [[3, 0], [2, 0], [2, 1], [1, 2], [0, 2], [0, 3]].freeze
    TOLERANCE = 0.000001
    PAIR_KEYS = %w[own_alias_external_id opponent_alias_external_id own_skill_level opponent_skill_level
                   own_sample_size opponent_sample_size score_distribution].sort.freeze
    SCORE_KEYS = %w[opponent_points points probability].freeze

    def initialize(matchups, scores)
      @matchups = matchups
      @scores = scores
    end

    def valid?
      return false unless @matchups.is_a?(Array) && @matchups.size == 5 && @matchups.all? { |pair| valid_pair?(pair) }
      return false unless legal_roster?('own') && legal_roster?('opponent')

      aliases = @matchups.flat_map { |pair| pair.values_at('own_alias_external_id', 'opponent_alias_external_id') }
      return false unless aliases.uniq.size == 10

      @distribution = distribution(@scores)
      return false unless @distribution

      expected = @matchups.reduce({ [0, 0] => 1.0 }) do |total, pair|
        convolve(total, distribution(pair['score_distribution']))
      end
      (@distribution.keys - expected.keys).empty? &&
        expected.all? { |score, probability| near?(@distribution.fetch(score, 0), probability) }
    end

    def probabilities
      result = [0.0, 0.0, 0.0]
      @distribution.each do |(own, opponent), probability|
        result[(if own > opponent
                  0
                else
                  (own == opponent ? 1 : 2)
                end)] += probability
      end
      result
    end

    private

    def valid_pair?(pair)
      return false unless pair.is_a?(Hash) && pair.keys.sort == PAIR_KEYS

      valid_sides = %w[own opponent].all? do |side|
        id = pair["#{side}_alias_external_id"]
        skill = pair["#{side}_skill_level"]
        count = pair["#{side}_sample_size"]
        id.is_a?(String) && id.match?(PredictionSnapshot::EXTERNAL_ID) &&
          skill.is_a?(Integer) && (2..7).cover?(skill) && count.is_a?(Integer) && count >= 0
      end

      return false unless valid_sides

      probabilities = distribution(pair['score_distribution'])
      probabilities && probabilities.keys.sort == INDIVIDUAL_SCORES.sort
    end

    def legal_roster?(side)
      skills = @matchups.map { |pair| pair["#{side}_skill_level"] }
      skills.sum <= 23 && skills.count { |skill| skill >= 6 } <= 2
    end

    def distribution(rows)
      return unless rows.is_a?(Array) && rows.size.between?(1, 256)

      result = {}
      rows.each do |row|
        return unless row.is_a?(Hash) && row.keys.sort == SCORE_KEYS

        points, opponent, probability = row.values_at('points', 'opponent_points', 'probability')
        return unless [points, opponent].all? { |score| score.is_a?(Integer) && (0..15).cover?(score) }
        return unless probability.is_a?(Numeric) && probability.finite? && (0..1).cover?(probability)
        return if result.key?([points, opponent])

        result[[points, opponent]] = probability
      end
      result if near?(result.values.sum, 1)
    end

    def convolve(left, right)
      result = Hash.new(0.0)
      left.each do |(a, b), p|
        right.each { |(c, d), q| result[[a + c, b + d]] += p * q }
      end
      result
    end

    def near?(left, right)
      (left - right).abs < TOLERANCE
    end
  end
end
