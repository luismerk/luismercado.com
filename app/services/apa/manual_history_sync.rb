module Apa
  class ManualHistorySync
    def initialize(owner:, connection: TemporaryConnection.new)
      @owner = owner
      @connection = connection
    end

    def call(token:, retry_started_at: nil, match_external_id: nil, full_history: false, partial_only: false,
             sync_started_at: nil)
      raise TemporaryConnection::Disabled, 'History sync requires admin access.' unless @owner.admin?

      cutoff = full_history ? nil : 5.years.ago
      if retry_started_at || match_external_id || partial_only
        matches = HistoryMatchImport.new(owner: @owner, connection: @connection).call(token: token,
                                                                                      max_requests: match_external_id ? 1 : 12, time_budget: 8, retry_started_at: retry_started_at, match_external_id: match_external_id, cutoff: cutoff, partial_only: partial_only, focused: true)
        return progress.merge(batch: { matches: matches })
      end
      scope = HistorySyncScope.new(owner: @owner)
      players = scope.players
      discovery = HistoryDiscovery.new(owner: @owner, connection: @connection).call(token: token, players: players,
                                                                                    max_requests: 12, time_budget: 8, cutoff: cutoff, sync_started_at: sync_started_at)
      if %w[authorization_expired authorization_rejected].include?(discovery.dig(:interruption, :reason))
        return progress.merge(batch: { discovery: discovery,
                                       schedules: { imported_teams: 0, requests: 0, status: 'interrupted' },
                                       matches: { requests: 0, status: 'interrupted' } })
      end
      if discovery[:status] != 'interrupted'
        recovery = HistoryDivisionRecovery.new(owner: @owner, connection: @connection).call(token: token,
                                                                                            players: players, cutoff: cutoff)
        discovery[:requests] += recovery[:requests]
        discovery[:division_recovery] = recovery
        if recovery[:status] == 'interrupted'
          discovery[:status] = 'interrupted'
          discovery[:interruption] = recovery[:interruption]
        end
      end
      schedules = HistoryScheduleImport.new(owner: @owner, connection: @connection).call(token: token,
                                                                                         max_requests: 12, time_budget: 8, cutoff: cutoff, team_ids: scope.team_ids)
      matches = HistoryMatchImport.new(owner: @owner, connection: @connection).call(token: token, max_requests: 12,
                                                                                    time_budget: 8, cutoff: cutoff, focused: true)
      progress.merge(batch: { discovery: discovery, schedules: schedules, matches: matches })
    end

    def progress
      sessions = HistorySession.where(owner: @owner)
      teams = HistoryTeam.where(owner: @owner).where.not(membership_discovered_at: nil)
      matches = HistoryTeamMatch.where(session_id: sessions.select(:id))
      { players: HistoryPlayer.where(owner: @owner).count, sessions: sessions.count,
        teams: teams.count, schedules_imported: teams.where.not(schedule_imported_at: nil).count,
        team_matches: matches.count, failed_matches: matches.without_byes.without_forfeit_exclusions.where.not(scores_failure: nil).count,
        failure_reasons: matches.without_byes.without_forfeit_exclusions.where.not(scores_failure: nil).group(:scores_failure).count, scored_matches: matches.where.not(scores_imported_at: nil).count,
        individual_matches: HistoryPlayerMatch.where(team_match_id: matches.select(:id)).count }
    end
  end
end
