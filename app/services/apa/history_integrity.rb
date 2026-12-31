module Apa
  class HistoryIntegrity
    def initialize(owner:)
      @owner = owner
    end

    def call
      matches = HistoryTeamMatch.where(session_id: HistorySession.where(owner: @owner).select(:id))
      rows = HistoryPlayerMatch.where(team_match_id: matches.select(:id))
      counts = Hash.new(0)
      rows.includes(:team_match, home_membership: :player, away_membership: :player).find_each do |row|
        counts[:individual_matches] += 1
        problems = self.class.problems(row, owner_id: @owner.id)
        counts[:valid_matches] += 1 if problems.empty?
        problems.each { |problem| counts[problem] += 1 }
      end
      counts[:invalid_matches] = counts[:individual_matches] - counts[:valid_matches]
      counts[:missing_dates] = matches.where(starts_at: nil).count
      counts[:team_matches] = matches.count
      counts[:players] = HistoryPlayer.where(owner: @owner).count
      counts[:imported_team_matches] = matches.where.not(scores_imported_at: nil).count
      counts[:partial_imports] =
        matches.where.not(scores_imported_at: nil).count - rows.group(:team_match_id).having('COUNT(*) = 5').where(team_match_id: matches.where.not(scores_imported_at: nil).select(:id)).count.size
      %i[individual_matches valid_matches invalid_matches invalid_scores invalid_skills invalid_positions
         identity_conflicts missing_dates team_matches players imported_team_matches partial_imports].to_h do |key|
        [key, counts[key]]
      end
    end

    def self.problems(row, owner_id:)
      issues = []
      pair = row.winner_side == 'home' ? [row.home_points, row.away_points] : [row.away_points, row.home_points]
      issues << :invalid_scores unless %w[home
                                          away].include?(row.winner_side) && [[3, 0], [2, 0], [2, 1]].include?(pair)
      issues << :invalid_skills unless [row.home_skill_level, row.away_skill_level].all? do |skill|
        skill == 0 || (2..7).cover?(skill)
      end
      issues << :invalid_positions unless (1..5).cover?(row.position)
      home = row.home_membership
      away = row.away_membership
      issues << :identity_conflicts unless home && away && home.player && away.player &&
                                           home.team_id == row.team_match.home_team_id && away.team_id == row.team_match.away_team_id &&
                                           home.player_id != away.player_id && [home.player.owner_id,
                                                                                away.player.owner_id].all? do |id|
                                                                                 id == owner_id
                                                                               end
      issues
    end
  end
end
