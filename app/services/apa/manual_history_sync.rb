module Apa
  class ManualHistorySync
    def initialize(owner:, connection: TemporaryConnection.new)
      @owner = owner
      @connection = connection
    end

    def call(token:, retry_started_at: nil, match_external_id: nil, full_history: false, partial_only: false)
      raise TemporaryConnection::Disabled, "History sync requires admin access." unless @owner.admin?
      cutoff = full_history ? nil : 5.years.ago
      if retry_started_at || match_external_id || partial_only
        matches = HistoryMatchImport.new(owner: @owner, connection: @connection).call(token: token, max_requests: match_external_id ? 1 : 12, time_budget: 8, retry_started_at: retry_started_at, match_external_id: match_external_id, cutoff: cutoff, partial_only: partial_only)
        return progress.merge(batch: { matches: matches })
      end
      teams = LeagueSnapshot.find_by(owner: @owner)&.teams || []
      players = teams.flat_map do |team|
        Array(team["players"]) + (team["opponent_rosters"] || {}).values.flat_map { |roster| Array(roster["players"]) }
      end.map(&:deep_symbolize_keys)
      discovery = HistoryDiscovery.new(owner: @owner, connection: @connection).call(token: token, players: players, max_requests: 12, time_budget: 8, cutoff: cutoff)
      if discovery[:status] != "interrupted"
        recovery = HistoryDivisionRecovery.new(owner: @owner, connection: @connection).call(token: token, players: players, cutoff: cutoff)
        discovery[:requests] += recovery[:requests]
        discovery[:division_recovery] = recovery
        if recovery[:status] == "interrupted"
          discovery[:status] = "interrupted"
          discovery[:interruption] = recovery[:interruption]
        end
      end
      schedules = HistoryScheduleImport.new(owner: @owner, connection: @connection).call(token: token, max_requests: 12, time_budget: 8, cutoff: cutoff)
      matches = HistoryMatchImport.new(owner: @owner, connection: @connection).call(token: token, max_requests: 12, time_budget: 8, cutoff: cutoff)
      progress.merge(batch: { discovery: discovery, schedules: schedules, matches: matches })
    end

    def progress
      sessions = HistorySession.where(owner: @owner)
      teams = HistoryTeam.where(owner: @owner).where.not(membership_discovered_at: nil)
      matches = HistoryTeamMatch.where(session_id: sessions.select(:id))
      { players: HistoryPlayer.where(owner: @owner).count, sessions: sessions.count,
        teams: teams.count, schedules_imported: teams.where.not(schedule_imported_at: nil).count,
        team_matches: matches.count, failed_matches: matches.without_byes.where.not(scores_failure: nil).count,
        failure_reasons: matches.without_byes.where.not(scores_failure: nil).group(:scores_failure).count, scored_matches: matches.where.not(scores_imported_at: nil).count,
        individual_matches: HistoryPlayerMatch.where(team_match_id: matches.select(:id)).count }
    end
  end
end
