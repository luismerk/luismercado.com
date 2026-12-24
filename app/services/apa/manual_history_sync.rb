module Apa
  class ManualHistorySync
    def initialize(owner:, connection: TemporaryConnection.new)
      @owner = owner
      @connection = connection
    end

    def call(token:)
      raise TemporaryConnection::Disabled, "History sync requires admin access." unless @owner.admin?
      teams = LeagueSnapshot.find_by(owner: @owner)&.teams || []
      players = teams.flat_map do |team|
        Array(team["players"]) + (team["opponent_rosters"] || {}).values.flat_map { |roster| Array(roster["players"]) }
      end.map(&:deep_symbolize_keys)
      discovery = HistoryDiscovery.new(owner: @owner, connection: @connection).call(token: token, players: players, max_requests: 12, time_budget: 8)
      return progress.merge(batch: { discovery: discovery }) if discovery[:status] == "interrupted"
      recovery = HistoryDivisionRecovery.new(owner: @owner, connection: @connection).call(token: token, players: players)
      discovery[:requests] += recovery[:requests]
      discovery[:division_recovery] = recovery
      return progress.merge(batch: { discovery: discovery.merge(status: "interrupted") }) if recovery[:status] == "interrupted"
      schedules = HistoryScheduleImport.new(owner: @owner, connection: @connection).call(token: token, max_requests: 12, time_budget: 8)
      return progress.merge(batch: { discovery: discovery, schedules: schedules }) if schedules[:status] == "interrupted"
      matches = HistoryMatchImport.new(owner: @owner, connection: @connection).call(token: token, max_requests: 12, time_budget: 8)
      progress.merge(batch: { discovery: discovery, schedules: schedules, matches: matches })
    end

    def progress
      sessions = HistorySession.where(owner: @owner)
      teams = HistoryTeam.where(owner: @owner).where.not(membership_discovered_at: nil)
      matches = HistoryTeamMatch.where(session_id: sessions.select(:id))
      { players: HistoryPlayer.where(owner: @owner).count, sessions: sessions.count,
        teams: teams.count, schedules_imported: teams.where.not(schedule_imported_at: nil).count,
        team_matches: matches.count, failed_matches: matches.where.not(scores_failure: nil).count,
        failure_reasons: matches.where.not(scores_failure: nil).group(:scores_failure).count, scored_matches: matches.where.not(scores_imported_at: nil).count,
        individual_matches: HistoryPlayerMatch.where(team_match_id: matches.select(:id)).count }
    end
  end
end
