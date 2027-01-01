module Apa
  class MatchScoreProjection
    def self.call(match, match_id:, team_id:)
      unless match.is_a?(Hash) && match['id'].to_s == match_id.to_s &&
             match['type'] == 'EIGHT' && match['isFinalized'] == true && match['isScored'] == true &&
             [match.dig('home', 'id').to_s, match.dig('away', 'id').to_s].include?(team_id.to_s)
        raise TemporaryConnection::UnexpectedResponse, 'Invalid finalized APA match.'
      end

      results = match['results']
      unless results.is_a?(Array) && results.size == 2 && results.all? { |row| row.is_a?(Hash) } &&
             results.map { |row| row['homeAway'] }.sort == %w[AWAY HOME]
        raise TemporaryConnection::UnexpectedResponse, 'Invalid APA match results.'
      end

      sides = results.index_by { |row| row['homeAway'] }
      groups = %w[HOME AWAY].map do |side|
        scores = sides.fetch(side)['scores']
        unless scores.is_a?(Array) && scores.size <= 10 && scores.all? { |row| row.is_a?(Hash) }
          raise TemporaryConnection::UnexpectedResponse, 'Invalid APA match scores.'
        end

        scores.group_by { |row| row['matchPositionNumber'] }
      end
      (1..5).flat_map do |position|
        pair = groups.map { |group| group[position] }
        next [] unless pair.all? { |rows| rows&.one? }

        a, b = pair.map(&:first)
        next [] unless [a, b].all? { |row| valid_score?(row) }
        next [] unless [a['winLoss'], b['winLoss']].sort == %w[L W]

        winner, loser = [a, b].sort_by { |row| row['winLoss'] == 'W' ? 0 : 1 }
        next [] unless [[3, 0], [2, 0],
                        [2, 1]].include?([winner['eightBallMatchPointsEarned'], loser['eightBallMatchPointsEarned']])
        next [] if a['id'].to_s == b['id'].to_s || a.dig('player', 'id').to_s == b.dig('player', 'id').to_s

        [[a, b], [b, a]].map do |own, other|
          {
            external_id: own['id'].to_s, match_external_id: match_id.to_s,
            player_external_id: own.dig('player', 'id').to_s,
            opponent_external_id: other.dig('player', 'id').to_s,
            skill_level: own['skillLevel'], opponent_skill_level: other['skillLevel'],
            points: own['eightBallMatchPointsEarned'], opponent_points: other['eightBallMatchPointsEarned'],
            racks_won: own['eightBallWins'], opponent_racks_won: other['eightBallWins'],
            won: own['winLoss'] == 'W', match_position: position
          }
        end
      end
    end

    # Called only after the result structure has passed projection validation.
    def self.empty_score_reason(match)
      rows = match.fetch('results').flat_map { |side| side.fetch('scores') }
      return 'Missing historical scoresheet.' if rows.empty?
      return 'Historical scores contain only forfeits.' if rows.all? { |row| row['matchForfeited'] == true }
      return 'Historical scores contain only incomplete or doubles matches.' if rows.all? do |row|
        row['incompleteMatch'] == true || row['doublesMatch'] == true
      end

      return 'Historical scores have no paired positions.' if (1..5).none? do |position|
        match.fetch('results').all? { |side| side.fetch('scores').count { |row| row['matchPositionNumber'] == position } == 1 }
      end

      groups = match.fetch('results').map { |side| side.fetch('scores').group_by { |row| row['matchPositionNumber'] } }
      reasons = (1..5).filter_map do |position|
        pair = groups.map { |group| group[position] }
        next unless pair.all? { |entries| entries&.one? }

        paired_score_reason(pair.map(&:first))
      end.uniq
      reasons.one? ? reasons.first : 'Historical scores have mixed validation failures.'
    end

    def self.paired_score_reason(pair)
      return 'Historical paired scores contain excluded play.' if pair.any? do |row|
        %w[matchForfeited incompleteMatch doublesMatch].any? { |key| row[key] == true }
      end
      return 'Historical paired scores have invalid identities.' unless pair.all? do |row|
        row['player'].is_a?(Hash) &&
          [row['id'], row.dig('player', 'id')].all? { |id| id.to_s.match?(/\A[1-9][0-9]{0,19}\z/) }
      end
      if pair.map { |row| row['id'].to_s }.uniq.one? || pair.map { |row| row.dig('player', 'id').to_s }.uniq.one?
        return 'Historical paired scores have invalid identities.'
      end
      return 'Historical paired scores have invalid skills.' unless pair.all? do |row|
        skill = row['skillLevel']
        skill.is_a?(Integer) && (skill.zero? || skill.between?(2, 7))
      end
      return 'Historical paired scores have invalid play flags.' unless pair.all? do |row|
        %w[matchForfeited incompleteMatch doublesMatch].all? { |key| row[key] == false }
      end
      return 'Historical paired scores have invalid winners.' unless pair.map { |row| row['winLoss'] }.sort_by(&:to_s) == %w[L W]
      return 'Historical paired scores have invalid racks.' unless pair.all? do |row|
        row['eightBallWins'].is_a?(Integer) && row['eightBallWins'] >= 0
      end

      'Historical paired scores have invalid points.'
    end
    private_class_method :paired_score_reason

    def self.valid_score?(row)
      row['player'].is_a?(Hash) &&
        [row['id'], row.dig('player', 'id')].all? { |id| id.to_s.match?(/\A[1-9][0-9]{0,19}\z/) } &&
        row['skillLevel'].is_a?(Integer) && (row['skillLevel'].zero? || row['skillLevel'].between?(2, 7)) &&
        %w[matchForfeited incompleteMatch doublesMatch].all? { |key| row[key] == false } &&
        row['eightBallWins'].is_a?(Integer) && row['eightBallWins'] >= 0 &&
        row['eightBallMatchPointsEarned'].is_a?(Integer) && row['eightBallMatchPointsEarned'].between?(0, 3) &&
        %w[W L].include?(row['winLoss'])
    end
    private_class_method :valid_score?
  end
end
