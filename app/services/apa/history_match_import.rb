require "timeout"

module Apa
  class HistoryMatchImport
    def initialize(owner:, connection: TemporaryConnection.new)
      @owner = owner
      @connection = connection
    end

    def call(token:, max_requests: 20, time_budget: 20)
      raise TemporaryConnection::Disabled, "History import requires admin access." unless @owner.admin?
      deadline = Process.clock_gettime(Process::CLOCK_MONOTONIC) + time_budget
      requests = 0
      imported = 0
      failures = 0
      pending = HistoryTeamMatch.where(session_id: HistorySession.where(owner: @owner).select(:id), scores_imported_at: nil)
      matches = pending.where("starts_at <= ? OR (home_points IS NOT NULL AND away_points IS NOT NULL)", Time.current).order(Arel.sql("scores_attempted_at ASC NULLS FIRST"), starts_at: :desc, id: :desc)
      matches.each do |match|
        remaining = deadline - Process.clock_gettime(Process::CLOCK_MONOTONIC)
        break if requests >= max_requests || remaining <= 0
        requests += 1
        match.update!(scores_attempted_at: Time.current)
        begin
          result = Timeout.timeout(remaining, TemporaryConnection::Unavailable) do
            @connection.fetch_historical_match(token: token, match_id: match.external_id, home_team_id: match.home_team.external_id, away_team_id: match.away_team.external_id)
          end
          @owner.with_lock do
            memberships = %w[home away].to_h do |side|
              team = side == "home" ? match.home_team : match.away_team
              [side, result.fetch(:rosters).fetch(side).group_by { |row| row[:external_id] }.filter_map do |id, rows|
                next unless rows.one?
                row = rows.first
                player = HistoryPlayer.find_or_initialize_by(owner: @owner, alias_external_id: row.fetch(:alias_external_id))
                player.name = row.fetch(:name) if player.new_record?
                player.save!
                membership = HistoryMembership.find_or_initialize_by(team: team, external_id: id)
                if membership.persisted? && membership.player_id != player.id
                  raise TemporaryConnection::UnexpectedResponse, "Conflicting historical player identity."
                end
                membership.update!(player: player)
                [id, membership]
              end.to_h]
            end
            result.fetch(:scores).group_by { |score| score[:match_position] }.each do |position, scores|
              home = scores.find { |score| memberships["home"].key?(score[:player_external_id]) }
              away = scores.find { |score| memberships["away"].key?(score[:player_external_id]) }
              unless scores.size == 2 && home && away && home[:opponent_external_id] == away[:player_external_id]
                raise TemporaryConnection::UnexpectedResponse, "Unresolved historical score identities."
              end
              record = HistoryPlayerMatch.find_or_initialize_by(team_match: match, position: position)
              record.update!(home_membership: memberships["home"].fetch(home[:player_external_id]), away_membership: memberships["away"].fetch(away[:player_external_id]),
                home_skill_level: home[:skill_level], away_skill_level: away[:skill_level], home_racks: home[:racks_won], away_racks: away[:racks_won],
                home_points: home[:points], away_points: away[:points], winner_side: home[:won] ? "home" : "away")
            end
            match.update!(scores_imported_at: Time.current, scores_failure: nil)
          end
          imported += 1
        rescue TemporaryConnection::UnexpectedResponse
          match.update!(scores_failure: "unsupported_response")
          failures += 1
        end
      end
      { imported_matches: imported, requests: requests, failures: failures, eligible_matches: matches.count + imported, status: "complete_batch" }
    rescue TemporaryConnection::Error
      { imported_matches: imported || 0, requests: requests || 0, failures: failures || 0, status: "interrupted" }
    end
  end
end
