module Apa
  class HistoryEvidence
    def initialize(owner:)
      @owner = owner
    end

    def call(teams: [], all: false, focused: false, verified_before: nil)
      aliases = teams.flat_map do |team|
        Array(team["players"]) + (team["opponent_rosters"] || {}).values.flat_map { |roster| Array(roster["players"]) }
      end.filter_map { |player| player["alias_external_id"].presence }.uniq
      players = HistoryPlayer.where(owner: @owner, alias_external_id: aliases)
      memberships = HistoryMembership.where(player_id: players.select(:id)).select(:id)
      team_matches = HistoryTeamMatch.where(session_id: HistorySession.where(owner: @owner).select(:id))
      rows = HistoryPlayerMatch.where(team_match_id: team_matches.select(:id))
      rows = rows.where(home_membership_id: memberships).or(rows.where(away_membership_id: memberships)) unless all
      rows = HistorySyncScope.new(owner: @owner).evidence_rows(rows) if focused
      rows = rows.includes(team_match: :session, home_membership: [:player, :team], away_membership: [:player, :team])
      if verified_before
        rows = rows.where("apa_history_player_matches.updated_at <= ?", verified_before).to_a.select do |row|
          row.team_match.starts_at && row.team_match.starts_at < verified_before &&
            row.team_match.updated_at <= verified_before &&
            HistoryIntegrity.problems(row, owner_id: @owner.id).empty?
        end
      end
      if all
        counts = Hash.new(0)
        rows = rows.to_a.select do |row|
          counts[:stored] += 1
          issues = HistoryIntegrity.problems(row, owner_id: @owner.id)
          issues << :missing_date unless row.team_match.starts_at
          issues << :future_date if row.team_match.starts_at && row.team_match.starts_at >= Time.current
          counts[:excluded] += 1 if issues.any?
          issues.each { |issue| counts[issue] += 1 }
          issues.empty?
        end
        counts[:eligible] = rows.size
      end
      evidence = rows.group_by { |row| row.team_match.external_id }.transform_values do |matches|
        { status: "complete", scores: matches.flat_map do |row|
          %w[home away].map do |side|
            other = side == "home" ? "away" : "home"
            membership = row.public_send("#{side}_membership")
            opponent = row.public_send("#{other}_membership")
            { external_id: "history:#{row.team_match.external_id}:#{row.position}:#{side}",
              match_external_id: row.team_match.external_id, match_position: row.position,
              player_external_id: membership.external_id, alias_external_id: membership.player.alias_external_id,
              opponent_external_id: opponent.external_id, opponent_alias_external_id: opponent.player.alias_external_id, opponent_name: opponent.player.name,
              player_name: membership.player.name, team_name: membership.team.name, team_external_id: membership.team.external_id,
              opponent_team_name: opponent.team.name, opponent_team_external_id: opponent.team.external_id,
              session_external_id: row.team_match.session.external_id, session_name: row.team_match.session.name, session_year: row.team_match.session.year, starts_at: row.team_match.starts_at,
              opponent_points: row.public_send("#{other}_points"), opponent_racks_won: row.public_send("#{other}_racks"),
              skill_level: row.public_send("#{side}_skill_level"),
              opponent_skill_level: row.public_send("#{other}_skill_level"), points: row.public_send("#{side}_points"),
              racks_won: row.public_send("#{side}_racks"), won: row.winner_side == side }
          end
        end }
      end
      all ? { history_evidence: evidence, coverage: counts } : evidence
    end
  end
end
