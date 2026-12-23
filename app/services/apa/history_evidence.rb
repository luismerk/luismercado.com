module Apa
  class HistoryEvidence
    def initialize(owner:)
      @owner = owner
    end

    def call(teams:)
      aliases = teams.flat_map do |team|
        Array(team["players"]) + (team["opponent_rosters"] || {}).values.flat_map { |roster| Array(roster["players"]) }
      end.filter_map { |player| player["alias_external_id"].presence }.uniq
      players = HistoryPlayer.where(owner: @owner, alias_external_id: aliases)
      memberships = HistoryMembership.where(player_id: players.select(:id)).select(:id)
      team_matches = HistoryTeamMatch.where(session_id: HistorySession.where(owner: @owner).select(:id))
      rows = HistoryPlayerMatch.where(team_match_id: team_matches.select(:id))
        .where(home_membership_id: memberships).or(HistoryPlayerMatch.where(team_match_id: team_matches.select(:id)).where(away_membership_id: memberships))
        .includes(:team_match, home_membership: :player, away_membership: :player)
      rows.group_by { |row| row.team_match.external_id }.transform_values do |matches|
        { status: "complete", scores: matches.flat_map do |row|
          %w[home away].map do |side|
            other = side == "home" ? "away" : "home"
            membership = row.public_send("#{side}_membership")
            opponent = row.public_send("#{other}_membership")
            { external_id: "history:#{row.team_match.external_id}:#{row.position}:#{side}",
              match_external_id: row.team_match.external_id, match_position: row.position,
              player_external_id: membership.external_id, alias_external_id: membership.player.alias_external_id,
              opponent_external_id: opponent.external_id, skill_level: row.public_send("#{side}_skill_level"),
              opponent_skill_level: row.public_send("#{other}_skill_level"), points: row.public_send("#{side}_points"),
              racks_won: row.public_send("#{side}_racks"), won: row.winner_side == side }
          end
        end }
      end
    end
  end
end
