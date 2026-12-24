module Apa
  class HistorySyncScope
    def initialize(owner:)
      @owner = owner
    end

    def self.players(teams)
      current = teams.reject { |team| team["in_latest_sync"] == false }
      (current.flat_map { |team| Array(team["players"]) } +
        current.flat_map { |team| (team["opponent_rosters"] || {}).values.flat_map { |roster| Array(roster["players"]) } })
        .map(&:deep_symbolize_keys).select { |player| player[:alias_external_id].present? }
        .uniq { |player| player[:alias_external_id].to_s }
    end

    def players
      self.class.players(LeagueSnapshot.find_by(owner: @owner)&.teams || [])
    end

    def team_ids
      HistoryMembership.joins(:player, :team).where(apa_history_players: { owner_id: @owner.id, alias_external_id: players.map { |p| p[:alias_external_id].to_s } })
        .where(apa_history_teams: { owner_id: @owner.id }).select(:team_id)
    end

    def matches(scope)
      ids = team_ids
      scope.where(home_team_id: ids).or(scope.where(away_team_id: ids))
    end
  end
end
