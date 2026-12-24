module Apa
  class HistoryScoreReconciliation
    def initialize(owner:)
      @owner = owner
    end

    def call
      matches = HistoryTeamMatch.where(session_id: HistorySession.where(owner: @owner).select(:id)).where.not(scores_imported_at: nil)
      rows = HistoryPlayerMatch.where(team_match_id: matches.select(:id)).pluck(:team_match_id, :position, :home_points, :away_points).group_by(&:first)
      counts = Hash.new(0)
      details = []
      matches.includes(:home_team, :away_team).find_each do |match|
        entries = rows.fetch(match.id, [])
        actual = [entries.sum { |row| row[2] }, entries.sum { |row| row[3] }]
        stored = [match.home_points, match.away_points]
        status = self.class.classify(stored, actual)
        counts[status] += 1
        counts[:partial_matching] += 1 if status == :matching && entries.map { |row| row[1] }.uniq.sort != (1..5).to_a
        next if status == :matching
        details << { id: match.external_id, home: match.home_team.name, away: match.away_team.name,
          starts_at: match.starts_at, stored: stored, individual: actual, status: status,
          missing_positions: (1..5).to_a - entries.map { |row| row[1] } }
      end
      { counts: %i[matching partial_matching missing_team_score individual_exceeds team_exceeds mixed_difference].to_h { |key| [key, counts[key]] },
        discrepancies: details.sort_by { |row| [row[:starts_at] || Time.at(0), row[:id].to_s] }.reverse.first(100),
        discrepancy_count: details.size }
    end

    def self.classify(stored, actual)
      return :missing_team_score if stored.any?(&:nil?)
      return :matching if stored == actual
      differences = stored.zip(actual).map { |team, individual| team - individual }
      return :mixed_difference if differences.any?(&:positive?) && differences.any?(&:negative?)
      return :individual_exceeds if differences.any?(&:negative?)
      :team_exceeds
    end
  end
end
