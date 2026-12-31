require 'timeout'

module Apa
  # Resume a bounded scan of viewer-owned historical divisions. Never infer
  # membership from team names or mark other divisions as fully discovered.
  class HistoryDivisionRecovery
    def initialize(owner:, connection:)
      @owner = owner
      @connection = connection
    end

    def call(token:, players:, max_requests: 12, time_budget: 8, cutoff: nil)
      requests = 0
      imported = 0
      context = {}
      deadline = Process.clock_gettime(Process::CLOCK_MONOTONIC) + time_budget
      aliases = players.map { |p| p[:alias_external_id].to_s }.uniq
      checkpoints = HistoryDiscoveryCheckpoint.where(owner: @owner, alias_external_id: aliases)
      sessions = checkpoints.flat_map(&:sessions).uniq { |s| s['external_id'] }
      sessions = sessions.select { |session| session['year'].to_i >= cutoff.year } if cutoff
      sessions.sort_by { |s| -s['external_id'].to_i }.each do |session|
        season = HistorySession.find_by(owner: @owner, external_id: session['external_id'])
        next unless season

        state = season.division_recovery_state.deep_symbolize_keys
        next if state[:owned_scope_complete] && state[:division_membership_version] == 1

        state = {} if state[:owned_scope_complete]
        unless state[:owned_scope] && state[:division_membership_version] == 1
          state = { owned_scope: true,
                    division_membership_version: 1 }
        end
        while requests < max_requests && Process.clock_gettime(Process::CLOCK_MONOTONIC) < deadline
          context = { stage: 'division_recovery', session_id: season.external_id, session_name: season.name,
                      operation: if state.key?(:leagues)
                                   if state[:leagues].any?
                                     'divisions'
                                   else
                                     state[:divisions].any? ? 'teams' : 'roster'
                                   end
                                 else
                                   'leagues'
                                 end }
          context[:team_id] = state[:teams].first[:id] if context[:operation] == 'roster' && state[:teams].any?
          requests += 1
          fetch = ->(&block) { Timeout.timeout(deadline - Process.clock_gettime(Process::CLOCK_MONOTONIC), HistoryDiscoveryError::BudgetExpired, &block) }
          if !state.key?(:leagues)
            state[:leagues] = fetch.call { @connection.fetch_history_leagues(token: token) }
            state[:divisions] = []
            state[:teams] = []
          elsif state[:leagues].any?
            state[:divisions].concat(fetch.call do
              @connection.fetch_history_divisions(token: token, league: state[:leagues].first,
                                                  session_id: season.external_id)
            end)
            state[:leagues].shift
          elsif state[:divisions].any?
            division = state[:divisions].first
            teams = fetch.call { @connection.fetch_history_division_teams(token: token, division_id: division) }
            state[:division_memberships] ||= {}
            state[:division_memberships][division.to_s] = teams.map { |team| team.fetch(:id).to_s }.uniq
            state[:teams].concat(teams.map { |team| team.merge(division_id: division) })
            state[:divisions].shift
          elsif state[:teams].any?
            candidate = state[:teams].first
            roster = fetch.call { @connection.fetch_history_roster(token: token, team_id: candidate[:id]) }
            @owner.with_lock do
              if candidate[:division_id].present?
                team = HistoryTeam.find_or_initialize_by(owner: @owner, external_id: candidate[:id].to_s)
                raise TemporaryConnection::UnexpectedResponse if team.persisted? && team.session_id != season.id

                team.update!(session: season, name: candidate[:name], membership_discovered_at: Time.current)
                roster.each do |row|
                  player = HistoryPlayer.find_or_create_by!(owner: @owner, alias_external_id: row[:alias_id]) do |p|
                    p.name = row[:name]
                  end
                  membership = HistoryMembership.find_or_initialize_by(team: team, external_id: row[:id])
                  if membership.persisted? && membership.player_id != player.id
                    raise TemporaryConnection::UnexpectedResponse
                  end

                  membership.update!(player: player)
                end
                state[:owned_team_ids] = (Array(state[:owned_team_ids]) + [team.id]).uniq
                imported += 1
              end
              state[:teams].shift
              season.update!(division_recovery_state: state)
            end
          else
            requests -= 1
            season.update!(division_recovery_completed_at: Time.current,
                           division_recovery_state: state.merge(owned_scope_complete: true))
            break
          end
          season.update!(division_recovery_state: state)
        end
        break if requests >= max_requests || Process.clock_gettime(Process::CLOCK_MONOTONIC) >= deadline
      end
      { requests: requests, imported_teams: imported, status: 'complete_batch' }
    rescue TemporaryConnection::Error => e
      { requests: requests, imported_teams: imported, status: 'interrupted',
        interruption: HistoryDiscoveryError.describe(e).merge(context || {}) }
    end
  end
end
