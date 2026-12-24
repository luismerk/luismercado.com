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
      distribution = Hash.new(0)
      bonus_counts = Hash.new(0)
      matches.includes(:home_team, :away_team).find_each do |match|
        entries = rows.fetch(match.id, [])
        actual = [entries.sum { |row| row[2] }, entries.sum { |row| row[3] }]
        stored = [match.home_points, match.away_points]
        status = self.class.classify(stored, actual)
        counts[status] += 1
        counts[:partial_matching] += 1 if status == :matching && entries.map { |row| row[1] }.uniq.sort != (1..5).to_a
        missing = (1..5).to_a - entries.map { |row| row[1] }
        bonus_status = self.class.bonus_classify(stored, actual, missing.size)
        bonus_counts[bonus_status] += 1
        unless stored.any?(&:nil?)
          delta = stored.zip(actual).map { |team, individual| team - individual }
          distribution[[missing.empty? ? "complete" : "partial", *delta]] += 1
        end
        next if status == :matching && bonus_status != :unresolved
        details << { id: match.external_id, home: match.home_team.name, away: match.away_team.name,
          starts_at: match.starts_at, stored: stored, individual: actual, status: status,
          missing_positions: missing, bonus_status: bonus_status }
      end
      { counts: %i[matching partial_matching missing_team_score individual_exceeds team_exceeds mixed_difference].to_h { |key| [key, counts[key]] },
        discrepancies: details.sort_by { |row| [row[:starts_at] || Time.at(0), row[:id].to_s] }.reverse.first(100),
        discrepancy_count: details.size,
        bonus_counts: %i[exact bonus_consistent partial_plausible unresolved missing_team_score].to_h { |key| [key, bonus_counts[key]] },
        difference_distribution: distribution.sort_by { |key, count| [-count, key] }.map { |(scope, home, away), count| { scope: scope, home: home, away: away, count: count } } }
    end

    LEGAL_OUTCOMES = [[3, 0], [2, 0], [2, 1], [1, 2], [0, 2], [0, 3]].freeze

    def self.bonus_classify(stored, actual, missing)
      return :missing_team_score if stored.any?(&:nil?)
      delta = stored.zip(actual).map { |team, individual| team - individual }
      return :unresolved unless (0..5).cover?(missing)
      bonuses = [0, 2].product([0, 2])
      return delta == [0, 0] ? :exact : :bonus_consistent if missing.zero? && bonuses.include?(delta)
      return :unresolved if missing.zero?
      # A missing position may have no awarded points (e.g. unplayed).
      # This is a feasibility check, not an imputation of individual results.
      possible = [[0, 0]]
      missing.times do
        possible = possible.product(LEGAL_OUTCOMES + [[0, 0]]).map { |a, b| [a[0] + b[0], a[1] + b[1]] }.uniq
      end
      bonuses.any? { |b| possible.include?([delta[0] - b[0], delta[1] - b[1]]) } ? :partial_plausible : :unresolved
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
