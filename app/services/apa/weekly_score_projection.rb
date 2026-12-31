module Apa
  class WeeklyScoreProjection
    def self.call(player, player_id:)
      unless player.is_a?(Hash) && player['id'].to_s == player_id.to_s && player['scores'].is_a?(Array) && player['scores'].size <= 200
        raise TemporaryConnection::UnexpectedResponse, 'Invalid APA player scores.'
      end

      player['scores'].filter_map do |row|
        next unless row.is_a?(Hash) && row['__typename'] == 'WeeklyScore'

        opponent = row['opponent']
        match = row['match']
        next unless opponent.is_a?(Hash) && match.is_a?(Hash) && opponent['player'].is_a?(Hash)

        ids = [row['id'], match['id'], opponent['player']['id']].map(&:to_s)
        next unless ids.all? { |id| id.match?(/\A[1-9][0-9]{0,19}\z/) }
        next unless [row['skillLevel'], opponent['skillLevel']].all? { |sl| sl.is_a?(Integer) && sl.between?(2, 7) }
        next unless row['forfeited'] == false && opponent['forfeited'] == false
        next unless [row['points'], opponent['points']].all? { |points| points.is_a?(Integer) && points.between?(0, 3) }
        next unless [[3, 0], [2, 0], [2, 1], [0, 3], [0, 2], [1, 2]].include?([row['points'], opponent['points']])

        {
          external_id: ids[0], match_external_id: ids[1], opponent_external_id: ids[2],
          skill_level: row['skillLevel'], opponent_skill_level: opponent['skillLevel'],
          points: row['points'], opponent_points: opponent['points'],
          won: row['points'] > opponent['points']
        }
      end.uniq { |score| score[:external_id] }
    end
  end
end
