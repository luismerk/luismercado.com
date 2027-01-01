require 'timeout'

module Apa
  class HistoryMatchImport
    def initialize(owner:, connection: TemporaryConnection.new)
      @owner = owner
      @connection = connection
    end

    def self.retryable(scope)
      scope = scope.without_byes
      complete_ids = HistoryPlayerMatch.where(team_match_id: scope.select(:id)).group(:team_match_id).having('COUNT(DISTINCT position) >= 5').select(:team_match_id)
      scope.where(scores_imported_at: nil).or(scope.where.not(id: complete_ids))
    end

    def call(token:, max_requests: 20, time_budget: 20, retry_started_at: nil, match_external_id: nil, cutoff: nil,
             partial_only: false, focused: false)
      raise TemporaryConnection::Disabled, 'History import requires admin access.' unless @owner.admin?

      deadline = Process.clock_gettime(Process::CLOCK_MONOTONIC) + time_budget
      requests = 0
      imported = 0
      recovered_positions = 0
      failures = 0
      deferred = 0
      pending = HistoryTeamMatch.where(session_id: HistorySession.where(owner: @owner).select(:id)).without_byes
      pending = HistorySyncScope.new(owner: @owner).matches(pending) if focused
      pending = if partial_only
                  self.class.retryable(pending).where.not(scores_imported_at: nil)
                elsif match_external_id
                  pending
                else
                  pending.where(scores_imported_at: nil).or(pending.where('scores_attempted_at < ?', 7.days.ago))
                end
      pending = pending.without_forfeit_exclusions unless match_external_id
      pending = pending.where('starts_at >= ?', cutoff) if cutoff && !match_external_id
      pending = if match_external_id
                  pending.where(external_id: match_external_id)
                else
                  pending.where('scores_attempted_at IS NULL OR scores_attempted_at < ?', retry_started_at || 1.day.ago)
                end
      matches = pending.where('starts_at <= ? OR (home_points IS NOT NULL AND away_points IS NOT NULL)', Time.current).order(
        Arel.sql('scores_attempted_at ASC NULLS FIRST'), starts_at: :desc, id: :desc
      )
      match = nil
      matches.each do |candidate|
        match = candidate
        remaining = deadline - Process.clock_gettime(Process::CLOCK_MONOTONIC)
        break if requests >= max_requests || remaining <= 0

        requests += 1
        match.update!(scores_attempted_at: Time.current)
        begin
          result = Timeout.timeout(remaining, TemporaryConnection::Unavailable) do
            @connection.fetch_historical_match(token: token, match_id: match.external_id,
                                               home_team_id: match.home_team.external_id, away_team_id: match.away_team.external_id)
          end
          if result[:deferred]
            match.update!(scores_failure: nil)
            deferred += 1
            next
          end
          if result.fetch(:scores).empty?
            raise TemporaryConnection::UnexpectedResponse, 'No valid historical individual scores.'
          end

          added = 0
          @owner.with_lock do
            match.reload
            memberships = %w[home away].to_h do |side|
              team = side == 'home' ? match.home_team : match.away_team
              [side, result.fetch(:rosters).fetch(side).group_by { |row| row[:external_id] }.filter_map do |id, rows|
                next unless rows.one?

                row = rows.first
                player = HistoryPlayer.find_or_initialize_by(owner: @owner, alias_external_id: row.fetch(:alias_external_id))
                player.name = row.fetch(:name) if player.new_record?
                player.save!
                membership = HistoryMembership.find_or_initialize_by(team: team, external_id: id)
                if membership.persisted? && membership.player_id != player.id
                  raise TemporaryConnection::UnexpectedResponse, 'Conflicting historical player identity.'
                end

                membership.update!(player: player)
                [id, membership]
              end.to_h]
            end
            result.fetch(:scores).group_by { |score| score[:match_position] }.each do |position, scores|
              home = scores.find { |score| memberships['home'].key?(score[:player_external_id]) }
              away = scores.find { |score| memberships['away'].key?(score[:player_external_id]) }
              unless scores.size == 2 && home && away && home[:opponent_external_id] == away[:player_external_id]
                raise TemporaryConnection::UnexpectedResponse, 'Unresolved historical score identities.'
              end

              record = HistoryPlayerMatch.find_or_initialize_by(team_match: match, position: position)
              new_position = record.new_record?
              record.update!(home_membership: memberships['home'].fetch(home[:player_external_id]), away_membership: memberships['away'].fetch(away[:player_external_id]),
                             home_skill_level: home[:skill_level], away_skill_level: away[:skill_level], home_racks: home[:racks_won], away_racks: away[:racks_won],
                             home_points: home[:points], away_points: away[:points], winner_side: home[:won] ? 'home' : 'away')
              added += 1 if new_position
            end
            match.update!(scores_imported_at: match.scores_imported_at || Time.current, scores_failure: nil)
          end
          recovered_positions += added
          imported += 1
        rescue TemporaryConnection::UnexpectedResponse => e
          reason = {
            'Invalid finalized APA match.' => 'invalid_finalized_match',
            'Invalid APA match results.' => 'invalid_match_results',
            'Invalid APA match scores.' => 'invalid_match_scores',
            'Conflicting historical match teams.' => 'conflicting_teams',
            'Missing historical roster.' => 'missing_roster',
            'Conflicting historical player identity.' => 'conflicting_player_identity',
            'Unresolved historical score identities.' => 'unresolved_score_identities',
            'APA response exceeds the temporary probe limit.' => 'response_too_large',
            'APA did not return the expected team data.' => 'graphql_response_rejected',
            'Historical scores have no paired positions.' => 'unpaired_positions',
            'Missing historical scoresheet.' => 'missing_scoresheet',
            'Historical scores contain only forfeits.' => 'forfeits_only',
            'Historical scores contain only incomplete or doubles matches.' => 'incomplete_or_doubles_only',
            'Historical scores have mixed validation failures.' => 'mixed_validation_failures',
            'Historical paired scores contain excluded play.' => 'excluded_play',
            'Historical paired scores have invalid identities.' => 'invalid_score_identities',
            'Historical paired scores have invalid skills.' => 'invalid_score_skills',
            'Historical paired scores have invalid play flags.' => 'invalid_play_flags',
            'Historical paired scores have invalid winners.' => 'invalid_score_winners',
            'Historical paired scores have invalid racks.' => 'invalid_score_racks',
            'Historical paired scores have invalid points.' => 'invalid_score_points',
            'No valid historical individual scores.' => 'no_valid_scores'
          }.fetch(e.message, 'unsupported_response')
          match.update!(scores_failure: reason)
          failures += 1
        end
      end
      { imported_matches: imported, requests: requests, failures: failures, deferred_matches: deferred,
        recovered_positions: recovered_positions, eligible_matches: matches.count, status: 'complete_batch' }
    rescue TemporaryConnection::Error
      match.update!(scores_attempted_at: nil) if match
      { imported_matches: imported || 0, requests: requests || 0, failures: failures || 0,
        recovered_positions: recovered_positions || 0, status: 'interrupted' }
    end
  end
end
