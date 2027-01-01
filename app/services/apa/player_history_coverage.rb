module Apa
  # Counts normalized appearances separately from prediction-eligible evidence.
  # Official historical membership totals are not persisted by the importer.
  class PlayerHistoryCoverage
    def initialize(owner:)
      @owner = owner
    end

    def call
      roster = HistorySyncScope.new(owner: @owner).players
      players = HistoryPlayer.where(owner: @owner, alias_external_id: roster.map { |p| p[:alias_external_id] }).index_by(&:alias_external_id)
      memberships = HistoryMembership.where(player_id: players.values.map(&:id)).includes(team: :session).to_a
      by_player = memberships.group_by(&:player_id)
      member_ids = memberships.map(&:id)
      rows = HistoryPlayerMatch.where(home_membership_id: member_ids).or(
        HistoryPlayerMatch.where(away_membership_id: member_ids)
      ).includes(:team_match, home_membership: :player, away_membership: :player)
      appearances = Hash.new { |hash, key| hash[key] = [] }
      rows.find_each do |row|
        valid = row.team_match.starts_at && row.team_match.starts_at < Time.current &&
                HistoryIntegrity.problems(row, owner_id: @owner.id).empty?
        [[row.home_membership, row.home_skill_level], [row.away_membership, row.away_skill_level]].each do |member, skill|
          appearances[member.player_id] << [row.id, skill, row.team_match.starts_at, valid] if member
        end
      end
      checkpoints = HistoryDiscoveryCheckpoint.where(owner: @owner).index_by(&:alias_external_id)
      teams = memberships.map(&:team).uniq
      pending = HistoryTeamMatch.without_byes.where(session_id: HistorySession.where(owner: @owner).select(:id))
                                .where(scores_imported_at: nil).without_forfeit_exclusions
                                .where('starts_at <= ? OR (home_points IS NOT NULL AND away_points IS NOT NULL)', Time.current)
      ids = teams.map(&:id)
      pending_by_team = Hash.new { |hash, key| hash[key] = [] }
      pending.where(home_team_id: ids).or(pending.where(away_team_id: ids)).pluck(:id, :home_team_id, :away_team_id).each do |id, home, away|
        pending_by_team[home] << id
        pending_by_team[away] << id
      end
      roster.map do |entry|
        alias_id = entry[:alias_external_id].to_s
        player = players[alias_id]
        player_teams = Array(by_player[player&.id]).map(&:team).uniq
        records = appearances[player&.id].uniq { |row| row.first }
        checkpoint = checkpoints[alias_id]
        sessions = Array(checkpoint&.sessions).select { |s| s['year'].to_i >= 5.years.ago.year }
        completed = Array(checkpoint&.completed_session_ids).map(&:to_s)
        dates = records.filter_map { |row| row[2] }
        skill = entry[:skill_level].to_i
        {
          alias_external_id: alias_id, name: entry[:name], skill_level: entry[:skill_level],
          imported_matches: records.size,
          current_skill_matches: skill.positive? ? records.count { |row| row[1] == skill } : nil,
          eligible_matches: records.count { |row| row[3] },
          eligible_current_skill_matches: skill.positive? ? records.count { |row| row[3] && row[1] == skill } : nil,
          earliest: dates.min, latest: dates.max,
          discovery_checked: checkpoint&.discovered_at.present?,
          pending_sessions: checkpoint&.discovered_at ? sessions.count { |s| !completed.include?(s['external_id'].to_s) } : nil,
          missing_schedules: player_teams.count { |team| team.schedule_imported_at.nil? },
          pending_team_matches: player_teams.flat_map { |team| pending_by_team[team.id] }.uniq.size,
          official_matches: nil
        }
      end.sort_by { |row| [row[:name].to_s.downcase, row[:alias_external_id]] }
    end
  end
end
