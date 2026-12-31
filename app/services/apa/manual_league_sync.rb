require 'timeout'

module Apa
  class ManualLeagueSync
    class Superseded < StandardError; end

    def self.enabled?
      ENV['APA_MANUAL_SYNC_ENABLED'] == 'true' && TemporaryConnection.roster_enabled?
    end

    def initialize(owner:, connection: TemporaryConnection.new)
      @owner = owner
      @connection = connection
    end

    def call(token:, include_player_stats: false)
      raise TemporaryConnection::Disabled, 'Manual APA sync is disabled.' unless self.class.enabled? && @owner.admin?

      started_at = Time.current
      # All upstream work precedes the database transaction. A timeout or any
      # failed roster request leaves the previous published snapshot unchanged.
      teams = Timeout.timeout(40, TemporaryConnection::Unavailable, 'APA sync took too long. Try again later.') do
        @connection.fetch_own_8_ball_rosters(token: token, include_player_stats: include_player_stats)
      end
      if teams.any? { |team| team.fetch(:players).any? { |player| player.fetch(:name) == 'Name unavailable' } }
        raise TemporaryConnection::UnexpectedResponse, 'APA returned incomplete player names. Previous data was kept.'
      end

      schedules = nil
      if ENV.fetch('APA_SCHEDULE_SYNC_ENABLED', 'true') == 'true'
        begin
          schedules = Timeout.timeout(40, TemporaryConnection::Unavailable, 'APA schedule sync timed out.') do
            @connection.fetch_own_team_schedules(token: token)
          end
        rescue TemporaryConnection::Error
          # Keep the previously published schedule if the experimental query fails.
          schedules = nil
        end
      end

      retained_teams = LeagueSnapshot.find_by(owner: @owner)&.teams || []
      retained_opponents = retained_teams.flat_map do |team|
        (team['opponent_rosters'] || {}).to_a
      end.group_by(&:first).transform_values do |entries|
        entries.map(&:last).max_by { |entry| [entry['players'].present? ? 1 : 0, entry['attempted_at'].to_s] }
      end
      opponents = nil
      if schedules.present? && ENV.fetch('APA_OPPONENT_SYNC_ENABLED', 'true') == 'true'
        begin
          opponents = Timeout.timeout(20, TemporaryConnection::Unavailable, 'APA opponent sync timed out.') do
            @connection.fetch_next_opponent_rosters(token: token, schedules: schedules, retained: retained_opponents)
          end
        rescue TemporaryConnection::Error
          # Opponent access is optional; never discard our own roster or schedule.
          opponents = nil
        end
      end

      history_schedules = retained_teams.to_h do |team|
        [team.fetch('external_id'), Array(team.dig('schedule', 'matches')).map(&:deep_symbolize_keys)]
      end
      (schedules || {}).each do |id, matches|
        history_schedules[id] = (Array(history_schedules[id]) + matches).index_by { |match| match[:external_id] }.values
      end

      match_histories = {}
      if include_player_stats && history_schedules.present? && ENV.fetch('APA_MATCH_SCORE_SYNC_ENABLED',
                                                                         'true') == 'true'
        begin
          match_histories = @connection.fetch_finalized_match_scores(token: token, schedules: history_schedules)
        rescue TemporaryConnection::Error
          match_histories = {}
        end
      end

      @owner.with_lock do
        snapshot = LeagueSnapshot.find_or_initialize_by(owner: @owner)
        if snapshot.synced_at && snapshot.synced_at > started_at
          raise Superseded,
                'A newer sync has already completed. Reload your teams.'
        end

        synced_at = Time.current
        previous = snapshot.teams.index_by { |team| team.fetch('external_id') }
        previous.transform_values! { |team| team.merge('in_latest_sync' => false) }
        teams.each do |team|
          id = team.fetch(:external_id)
          record = team.deep_stringify_keys.merge('last_seen_at' => synced_at.iso8601, 'in_latest_sync' => true)
          if include_player_stats
            record['player_statistics'] =
              { 'players' => record.fetch('player_statistics'), 'synced_at' => synced_at.iso8601 }
          elsif previous[id]&.key?('player_statistics')
            record['player_statistics'] = previous[id].fetch('player_statistics')
          end
          if schedules&.key?(id)
            old_matches = Array(previous[id]&.dig('schedule', 'matches')).index_by do |match|
              match.fetch('external_id')
            end
            schedules.fetch(id).each do |match|
              normalized = match.deep_stringify_keys
              old_matches[normalized.fetch('external_id')] = normalized
            end
            record['schedule'] = { 'matches' => old_matches.values, 'synced_at' => synced_at.iso8601 }
          elsif previous[id]&.key?('schedule')
            record['schedule'] = previous[id].fetch('schedule')
          end
          scouting = (previous[id]&.fetch('opponent_rosters', {}) || {}).deep_dup
          if opponents && schedules&.key?(id)
            opponent_ids = schedules.fetch(id).flat_map do |match|
              [match[:home], match[:away]].compact.map do |side|
                side[:external_id]
              end
            end.uniq - [id]
            retained_opponents.slice(*opponent_ids).each do |opponent_id, entry|
              scouting[opponent_id] ||= entry.deep_dup
            end
            opponents.slice(*opponent_ids).each do |opponent_id, opponent|
              entry = opponent.deep_stringify_keys
              scouting[opponent_id] = if entry.key?('players')
                                        entry.merge('synced_at' => synced_at.iso8601)
                                      else
                                        (scouting[opponent_id] || {}).merge(entry)
                                      end
              scouting[opponent_id]['attempted_at'] = synced_at.iso8601
            end
          end
          record['opponent_rosters'] = scouting if scouting.present?
          %w[weekly_scores match_score_history match_history_diagnostics].each do |key|
            record[key] = previous[id][key] if previous[id]&.key?(key)
          end
          previous[id] = record
        end
        previous.each do |id, record|
          history = (record.fetch('weekly_scores', {}) || {}).deep_dup
          match_ids = Array(history_schedules.fetch(id, [])).map { |match| match[:external_id] }
          match_history = (record.fetch('match_score_history', {}) || {}).deep_dup
          match_histories.slice(*match_ids).each do |match_id, result|
            entry = result.deep_stringify_keys
            match_history[match_id] = (match_history[match_id] || {}).merge(entry)
            match_history[match_id]['attempted_at'] = synced_at.iso8601
            match_history[match_id]['synced_at'] = synced_at.iso8601 if entry.key?('scores')
          end
          record['match_score_history'] = match_history if match_history.present?
          if include_player_stats
            record['match_history_diagnostics'] = { 'attempted_at' => synced_at.iso8601,
                                                    'schedule_available' => history_schedules.key?(id) == true,
                                                    'enabled' => ENV.fetch('APA_MATCH_SCORE_SYNC_ENABLED',
                                                                           'true') == 'true',
                                                    'scored_matches' => Array(history_schedules.fetch(id,
                                                                                                      [])).count do |match|
                                                      TemporaryConnection.match_history_candidate?(match)
                                                    end,
                                                    'attempted_matches' => match_histories.slice(*match_ids).size }
            history.each_value { |entry| entry['status'] = 'legacy_history' if entry['status'] == 'access_rejected' }
          elsif record.key?('match_history_diagnostics')
            record['match_history_diagnostics'] = record['match_history_diagnostics']
          end
          match_history.values.flat_map do |entry|
            Array(entry['scores'])
          end.group_by { |score| score.fetch('player_external_id') }.each do |player_id, scores|
            old = Array(history.dig(player_id, 'scores')).reject do |score|
              scores.any? do |fresh|
                fresh['match_external_id'] == score['match_external_id']
              end
            end
            history[player_id] = { 'scores' => (old + scores).uniq { |score| score.fetch('external_id') },
                                   'status' => 'complete', 'synced_at' => match_history.values.filter_map do |entry|
                                                             entry['synced_at']
                                                           end.max }
          end
          record['weekly_scores'] = history if history.present?
        end
        snapshot.update!(teams: previous.values, synced_at: synced_at)
        LeagueSyncObservation.create!(owner: @owner, synced_at: synced_at, teams: teams.map do |team|
          record = previous.fetch(team.fetch(:external_id)).deep_dup
          record.delete('player_statistics') unless include_player_stats
          record.delete('opponent_rosters')
          record.delete('weekly_scores')
          record.delete('match_score_history')
          record
        end)
        snapshot
      end
    end
  end
end
