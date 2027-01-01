require 'timeout'

module Apa
  class HistoryScheduleImport
    def initialize(owner:, connection: TemporaryConnection.new)
      @owner = owner
      @connection = connection
    end

    # Explicit roster scope includes teams discovered indirectly through scores.
    # Without a scope, retain the membership-discovered frontier.
    def call(token:, max_requests: 20, time_budget: 20, cutoff: nil, team_ids: nil)
      raise TemporaryConnection::Disabled, 'History import requires admin access.' unless @owner.admin?

      deadline = Process.clock_gettime(Process::CLOCK_MONOTONIC) + time_budget
      requests = 0
      imported = 0
      teams = HistoryTeam.where(owner: @owner)
      teams = team_ids ? teams.where(id: team_ids) : teams.where.not(membership_discovered_at: nil)
      teams = teams.joins(:session).order(Arel.sql('apa_history_teams.schedule_imported_at ASC NULLS FIRST'), 'apa_history_sessions.year DESC, apa_history_sessions.external_id DESC', :id)
      teams = teams.where('apa_history_sessions.year >= ?', cutoff.year) if cutoff
      teams.each do |team|
        next if team.schedule_imported_at && team.schedule_imported_at > 1.day.ago

        remaining = deadline - Process.clock_gettime(Process::CLOCK_MONOTONIC)
        break if requests >= max_requests || remaining <= 0

        requests += 1
        rows = Timeout.timeout(remaining, TemporaryConnection::Unavailable) do
          @connection.fetch_historical_team_schedule(token: token, team_id: team.external_id)
        end
        @owner.with_lock do
          rows.each do |row|
            next unless row[:home] && row[:away]
            next if cutoff && row[:starts_at].present? && Time.iso8601(row[:starts_at].to_s) < cutoff

            sides = %i[home away].map do |side|
              identity = row.fetch(side)
              record = HistoryTeam.find_or_initialize_by(owner: @owner, external_id: identity.fetch(:external_id))
              if record.persisted? && record.session_id != team.session_id
                raise TemporaryConnection::UnexpectedResponse, 'Conflicting historical team session.'
              end

              record.update!(session: team.session,
                             name: identity[:name].presence || record.name.presence || 'Name unavailable')
              record
            end
            match = HistoryTeamMatch.find_or_initialize_by(session: team.session, external_id: row.fetch(:external_id))
            if match.persisted? && [match.home_team_id, match.away_team_id] != sides.map(&:id)
              raise TemporaryConnection::UnexpectedResponse, 'Conflicting historical match teams.'
            end

            match.assign_attributes(home_team: sides[0], away_team: sides[1], week: row[:week],
                                    starts_at: row[:starts_at])
            if row[:scores]
              match.assign_attributes(home_points: row[:scores]['home'], away_points: row[:scores]['away'])
            end
            match.save!
          end
          team.reload.update!(schedule_imported_at: Time.current)
        end
        imported += 1
      end
      { imported_teams: imported, requests: requests, status: 'complete_batch' }
    rescue TemporaryConnection::Error
      { imported_teams: imported || 0, requests: requests || 0, status: 'interrupted' }
    end
  end
end
