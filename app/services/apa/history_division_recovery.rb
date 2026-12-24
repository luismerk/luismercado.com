require "timeout"

module Apa
  # Resume a bounded scan of viewer-owned historical divisions. Never infer
  # membership from team names or mark other divisions as fully discovered.
  class HistoryDivisionRecovery
    def initialize(owner:, connection:)
      @owner, @connection = owner, connection
    end

    def call(token:, players:, max_requests: 12, time_budget: 8, cutoff: nil)
      requests = 0
      imported = 0
      context = {}
      deadline = Process.clock_gettime(Process::CLOCK_MONOTONIC) + time_budget
      aliases = players.map { |p| p[:alias_external_id].to_s }.uniq
      checkpoints = HistoryDiscoveryCheckpoint.where(owner: @owner, alias_external_id: aliases)
      sessions = checkpoints.flat_map(&:sessions).uniq { |s| s["external_id"] }
      sessions = sessions.select { |session| session["year"].to_i >= cutoff.year } if cutoff
      sessions.sort_by { |s| -s["external_id"].to_i }.each do |session|
        season = HistorySession.find_by(owner: @owner, external_id: session["external_id"])
        next unless season
        next if season.division_recovery_completed_at
        missing = checkpoints.select { |c| c.completed_session_ids.include?(session["external_id"]) }.map(&:alias_external_id) - HistoryMembership.joins(:player, :team).where(apa_history_teams: { session_id: season.id }).pluck("apa_history_players.alias_external_id")
        next if missing.empty?
        state = season.division_recovery_state.deep_symbolize_keys
        while requests < max_requests && Process.clock_gettime(Process::CLOCK_MONOTONIC) < deadline
          context = { stage: "division_recovery", session_id: season.external_id, session_name: season.name,
            operation: !state.key?(:leagues) ? "leagues" : state[:leagues].any? ? "divisions" : state[:divisions].any? ? "teams" : "roster" }
          context[:team_id] = state[:teams].first[:id] if context[:operation] == "roster" && state[:teams].any?
          requests += 1
          Timeout.timeout(deadline - Process.clock_gettime(Process::CLOCK_MONOTONIC), HistoryDiscoveryError::BudgetExpired) do
            if !state.key?(:leagues)
              state[:leagues] = @connection.fetch_history_leagues(token: token)
              state[:divisions] = []
              state[:teams] = []
            elsif state[:leagues].any?
              state[:divisions].concat(@connection.fetch_history_divisions(token: token, league: state[:leagues].first, session_id: season.external_id))
              state[:leagues].shift
            elsif state[:divisions].any?
              state[:teams].concat(@connection.fetch_history_division_teams(token: token, division_id: state[:divisions].first))
              state[:divisions].shift
            elsif state[:teams].any?
              candidate = state[:teams].first
              roster = @connection.fetch_history_roster(token: token, team_id: candidate[:id])
              @owner.with_lock do
                if roster.any? { |p| aliases.include?(p[:alias_id]) }
                  team = HistoryTeam.find_or_initialize_by(owner: @owner, external_id: candidate[:id].to_s)
                  raise TemporaryConnection::UnexpectedResponse if team.persisted? && team.session_id != season.id
                  team.update!(session: season, name: candidate[:name], membership_discovered_at: Time.current)
                  roster.each do |row|
                    player = HistoryPlayer.find_or_create_by!(owner: @owner, alias_external_id: row[:alias_id]) { |p| p.name = row[:name] }
                    membership = HistoryMembership.find_or_initialize_by(team: team, external_id: row[:id])
                    raise TemporaryConnection::UnexpectedResponse if membership.persisted? && membership.player_id != player.id
                    membership.update!(player: player)
                  end
                  imported += 1
                end
                state[:teams].shift
                season.update!(division_recovery_state: state)
              end
            else
              requests -= 1
              season.update!(division_recovery_completed_at: Time.current, division_recovery_state: {})
              break
            end
            season.update!(division_recovery_state: state) unless season.division_recovery_completed_at
          end
        end
        break if requests >= max_requests || Process.clock_gettime(Process::CLOCK_MONOTONIC) >= deadline
      end
      { requests: requests, imported_teams: imported, status: "complete_batch" }
    rescue TemporaryConnection::Error => error
      { requests: requests, imported_teams: imported, status: "interrupted", interruption: HistoryDiscoveryError.describe(error).merge(context || {}) }
    end
  end
end
