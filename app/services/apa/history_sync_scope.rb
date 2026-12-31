module Apa
  class HistorySyncScope
    def initialize(owner:)
      @owner = owner
    end

    def self.players(teams)
      current = teams.reject { |team| team['in_latest_sync'] == false }
      (current.flat_map { |team| Array(team['players']) } +
        current.flat_map do |team|
          (team['opponent_rosters'] || {}).values.flat_map do |roster|
            Array(roster['players'])
          end
        end)
        .map(&:deep_symbolize_keys).select { |player| player[:alias_external_id].present? }
        .uniq { |player| player[:alias_external_id].to_s }
    end

    def self.teammates(teams)
      players(teams.map { |team| team.except('opponent_rosters') })
    end

    def teammates
      self.class.teammates(LeagueSnapshot.find_by(owner: @owner)&.teams || [])
    end

    def players
      self.class.players(LeagueSnapshot.find_by(owner: @owner)&.teams || [])
    end

    def owned_team_ids
      ids = HistorySession.where(owner: @owner).pluck(:division_recovery_state).flat_map do |state|
        state['owned_scope'] ? Array(state['owned_team_ids']) : []
      end
      HistoryTeam.where(owner: @owner, id: ids).select(:id)
    end

    def relevant_player_ids
      roster = HistoryPlayer.where(owner: @owner, alias_external_id: players.map { |p| p[:alias_external_id].to_s })
      division_players = HistoryMembership.where(team_id: owned_team_ids).select(:player_id)
      roster.or(HistoryPlayer.where(owner: @owner, id: division_players)).select(:id)
    end

    def evidence_rows(rows)
      memberships = HistoryMembership.where(player_id: relevant_player_ids).select(:id)
      owned_matches = HistoryTeamMatch.where(home_team_id: owned_team_ids, away_team_id: owned_team_ids).select(:id)
      rows.where(team_match_id: owned_matches).or(rows.where(home_membership_id: memberships)).or(rows.where(away_membership_id: memberships))
    end

    def team_ids
      memberships = HistoryMembership.joins(:player,
                                            :team).where(apa_history_players: { owner_id: @owner.id, alias_external_id: players.map do |p|
                                                           p[:alias_external_id].to_s
                                                         end })
                                                  .where(apa_history_teams: { owner_id: @owner.id }).select(:team_id)
      teams = HistoryTeam.where(owner: @owner)
      teams.where(id: memberships).or(teams.where(id: owned_team_ids)).select(:id)
    end

    def matches(scope)
      ids = team_ids
      scope.where(home_team_id: ids).or(scope.where(away_team_id: ids))
    end
  end
end
