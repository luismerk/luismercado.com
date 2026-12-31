module Apa
  # Only app-owned identifiers and operator-provided observations. No external
  # data identifiers, opponent records, network calls, or inferred match facts.
  class OwnTeamStatistics
    class Invalid < StandardError; end

    def self.capture(team:, input:)
      unless input.is_a?(Hash) && input.keys.sort == %w[players recorded_on session_label session_points]
        raise Invalid, "Enter a session, observation date and your team's player statistics."
      end

      label = input['session_label']
      unless label.is_a?(String) && label.strip.length.between?(1, 80) && !label.match?(/[[:cntrl:]]/)
        raise Invalid, 'Session label must be 1–80 characters without control characters.'
      end

      date = input['recorded_on']
      raise Invalid, 'Enter a valid observation date.' unless date.is_a?(String) && date.match?(/\A\d{4}-\d{2}-\d{2}\z/)

      begin
        date = Date.iso8601(date)
      rescue Date::Error
        raise Invalid, 'Enter a valid observation date.'
      end

      points = input['session_points']
      unless points.nil? || (points.is_a?(Integer) && points.between?(0, 100_000))
        raise Invalid, 'Session points must be a nonnegative whole number or unknown.'
      end

      roster = team.team_players.index_by(&:id)
      rows = input['players']
      unless rows.is_a?(Array) && rows.length == roster.length && rows.length.between?(1, 8)
        raise Invalid, 'Include exactly one observation for each player on your team.'
      end

      seen = []
      rows.each do |row|
        unless row.is_a?(Hash) && row.keys.sort == %w[matches_played matches_won player_id skill_level] &&
               row['player_id'].is_a?(Integer) && roster.key?(row['player_id']) && !seen.include?(row['player_id'])
          raise Invalid, "Include each of your own team's players exactly once."
        end

        seen << row['player_id']
        skill = row['skill_level']
        played = row['matches_played']
        won = row['matches_won']
        unless skill.nil? || (skill.is_a?(Integer) && skill.between?(2, 7))
          raise Invalid, 'Skill level must be 2–7 or unknown.'
        end
        next if (played.nil? && won.nil?) ||
                (played.is_a?(Integer) && won.is_a?(Integer) && played.between?(0, 10_000) && won.between?(0, played))

        raise Invalid,
              'Matches played and won must be whole numbers with wins no greater than played, or both unknown.'
      end

      team.with_lock do
        snapshot = team.team_stat_snapshots.create!(session_label: label.strip, recorded_on: date,
                                                    session_points: points)
        rows.each do |row|
          snapshot.player_stat_snapshots.create!(
            team_player: roster.fetch(row['player_id']), skill_level: row['skill_level'],
            matches_played: row['matches_played'], matches_won: row['matches_won']
          )
        end
        snapshot
      end
    rescue ActiveRecord::RecordNotUnique, ActiveRecord::RecordInvalid
      raise Invalid, 'Unable to save this observation. A snapshot for this date and session may already exist.',
            cause: nil
    end

    def self.serialize(snapshot)
      {
        id: snapshot.id, session_label: snapshot.session_label, recorded_on: snapshot.recorded_on.iso8601,
        session_points: snapshot.session_points, source: 'manual',
        players: snapshot.player_stat_snapshots.sort_by(&:team_player_id).map do |row|
          played = row.matches_played
          {
            player_id: row.team_player_id, name: row.team_player.name,
            skill_level: row.skill_level, matches_played: played, matches_won: row.matches_won,
            win_rate: played && played.positive? ? (100.0 * row.matches_won / played).round(1) : nil
          }
        end
      }
    end
  end
end
