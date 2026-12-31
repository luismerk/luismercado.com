require 'timeout'

module Apa
  class HistoryDiscovery
    def initialize(owner:, connection: TemporaryConnection.new)
      @owner = owner
      @connection = connection
    end

    # Explicit opt-in caller supplies verified roster identities. No token is persisted.
    def call(token:, players:, max_requests: 20, time_budget: 20, cutoff: nil, sync_started_at: nil)
      raise TemporaryConnection::Disabled, 'History discovery requires admin access.' unless @owner.admin?

      remaining = max_requests
      deadline = Process.clock_gettime(Process::CLOCK_MONOTONIC) + time_budget
      imported = 0
      context = {}
      players.uniq { |player| player[:alias_external_id] }.each do |row|
        alias_id = row[:alias_external_id].to_s
        next unless alias_id.match?(/\A[1-9][0-9]{0,9}\z/) && alias_id.to_i <= 2_147_483_647
        next if row[:name].blank? || row[:name] == 'Name unavailable'
        break if remaining <= 0 || deadline <= Process.clock_gettime(Process::CLOCK_MONOTONIC)

        checkpoint = @owner.with_lock do
          HistoryDiscoveryCheckpoint.find_or_create_by!(owner: @owner, alias_external_id: alias_id)
        end
        context = { stage: 'alias_sessions', alias_external_id: alias_id, player_name: row[:name] }
        refresh = checkpoint.discovered_at.nil? || checkpoint.discovered_at < (sync_started_at || 1.day.ago)
        if refresh
          remaining -= 1
          sessions = Timeout.timeout(deadline - Process.clock_gettime(Process::CLOCK_MONOTONIC),
                                     HistoryDiscoveryError::BudgetExpired) do
            @connection.fetch_alias_sessions(token: token, alias_id: alias_id)
          end
          @owner.with_lock do
            checkpoint.reload
            known_sessions = HistoryMembership.joins(:player, team: :session)
                                              .where(apa_history_players: { owner_id: @owner.id,
                                                                            alias_external_id: alias_id })
                                              .pluck('apa_history_sessions.external_id')
            checkpoint.update!(sessions: sessions, discovered_at: Time.current,
                               completed_session_ids: checkpoint.completed_session_ids & known_sessions)
          end
        end
        sessions = checkpoint.sessions.map(&:deep_symbolize_keys)
        sessions = sessions.select { |session| session[:year].to_i >= cutoff.year } if cutoff
        player = @owner.with_lock do
          HistoryPlayer.find_or_initialize_by(owner: @owner, alias_external_id: alias_id).tap do |record|
            record.update!(name: row[:name])
          end
        end
        sessions.sort_by { |session| [session[:year], session[:external_id].to_i] }.reverse_each do |session|
          next if checkpoint.completed_session_ids.include?(session[:external_id])
          break if remaining <= 0 || deadline <= Process.clock_gettime(Process::CLOCK_MONOTONIC)

          context = { stage: 'alias_memberships', alias_external_id: alias_id, player_name: row[:name],
                      session_id: session[:external_id], session_name: session[:name] }
          remaining -= 1
          memberships = Timeout.timeout(deadline - Process.clock_gettime(Process::CLOCK_MONOTONIC),
                                        HistoryDiscoveryError::BudgetExpired) do
            @connection.fetch_alias_memberships(token: token, alias_id: alias_id, session_id: session[:external_id])
          end
          @owner.with_lock do
            season = HistorySession.find_or_initialize_by(owner: @owner, external_id: session[:external_id])
            season.update!(name: session[:name], year: session[:year])
            memberships.each do |membership|
              team = HistoryTeam.find_or_initialize_by(owner: @owner, external_id: membership[:team_external_id])
              if team.persisted? && team.session_id != season.id
                raise TemporaryConnection::UnexpectedResponse, 'Conflicting historical team session.'
              end

              team.update!(session: season, name: membership[:team_name], membership_discovered_at: Time.current)
              record = HistoryMembership.find_or_initialize_by(team: team, external_id: membership[:player_external_id])
              if record.persisted? && record.player_id != player.id
                raise TemporaryConnection::UnexpectedResponse, 'Conflicting historical player identity.'
              end

              record.update!(player: player)
            end
            checkpoint.reload
            checkpoint.update!(completed_session_ids: (checkpoint.completed_session_ids + [session[:external_id]]).uniq)
          end
          imported += 1
        end
      end
      { imported_sessions: imported, requests: max_requests - remaining, status: 'complete_batch' }
    rescue TemporaryConnection::Error => e
      { imported_sessions: imported || 0, requests: max_requests - (remaining || max_requests), status: 'interrupted',
        interruption: HistoryDiscoveryError.describe(e).merge(context || {}) }
    end
  end
end
