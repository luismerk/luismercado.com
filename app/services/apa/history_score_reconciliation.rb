# frozen_string_literal: true

module Apa
  # Audit imported team scores against their underlying player results.
  class HistoryScoreReconciliation
    LEGAL_OUTCOMES = [[3, 0], [2, 0], [2, 1], [1, 2], [0, 2], [0, 3]].freeze
    EXPECTED_POSITIONS = (1..5).to_a.freeze

    def initialize(owner:)
      @owner = owner
    end

    def call
      matches = scored_matches
      rows = match_rows(matches)
      counts = Hash.new(0)
      bonus_counts = Hash.new(0)
      distribution = Hash.new(0)
      details = []

      totals = { counts: counts, bonus_counts: bonus_counts, distribution: distribution, details: details }
      matches.includes(:home_team, :away_team).find_each do |match|
        reconcile_match(match, rows.fetch(match.id, []), totals)
      end

      build_report(counts, bonus_counts, distribution, details)
    end

    def self.bonus_classify(stored, actual, missing)
      return :missing_team_score if stored.any?(&:nil?)

      delta = score_difference(stored, actual)
      return :unresolved unless (0..5).cover?(missing)

      bonuses = [0, 2].product([0, 2])
      return delta == [0, 0] ? :exact : :bonus_consistent if missing.zero? && bonuses.include?(delta)
      return :unresolved if missing.zero?

      possible = [[0, 0]]
      missing.times do
        possible = possible.product(LEGAL_OUTCOMES + [[0, 0]]).map do |a, b|
          [a[0] + b[0], a[1] + b[1]]
        end.uniq
      end
      bonuses.any? { |b| possible.include?([delta[0] - b[0], delta[1] - b[1]]) } ? :partial_plausible : :unresolved
    end

    def self.classify(stored, actual)
      return :missing_team_score if stored.any?(&:nil?)
      return :matching if stored == actual

      differences = score_difference(stored, actual)
      return :mixed_difference if differences.any?(&:positive?) && differences.any?(&:negative?)
      return :individual_exceeds if differences.any?(&:negative?)

      :team_exceeds
    end

    def self.score_difference(stored, actual)
      stored.zip(actual).map { |team, individual| team - individual }
    end

    private

    def scored_matches
      sessions = HistorySession.where(owner: @owner).select(:id)
      HistoryTeamMatch.where(session_id: sessions).where.not(scores_imported_at: nil)
    end

    def match_rows(matches)
      HistoryPlayerMatch.where(team_match_id: matches.select(:id))
                        .pluck(:team_match_id, :position, :home_points, :away_points)
                        .group_by(&:first)
    end

    def reconcile_match(match, entries, totals)
      actual = [entries.sum { |row| row[2] }, entries.sum { |row| row[3] }]
      stored = [match.home_points, match.away_points]
      status = self.class.classify(stored, actual)
      positions = entries.map(&:second)
      missing = EXPECTED_POSITIONS - positions
      bonus_status = self.class.bonus_classify(stored, actual, missing.size)

      tally_match(totals, status, positions, bonus_status)
      record_difference(totals[:distribution], stored, actual, missing)
      return if status == :matching && bonus_status != :unresolved

      totals[:details] << discrepancy(match, stored, actual, status: status,
                                                           missing: missing, bonus_status: bonus_status)
    end

    def tally_match(totals, status, positions, bonus_status)
      totals[:counts][status] += 1
      totals[:counts][:partial_matching] += 1 if status == :matching && positions.uniq.sort != EXPECTED_POSITIONS
      totals[:bonus_counts][bonus_status] += 1
    end

    def record_difference(distribution, stored, actual, missing)
      return if stored.any?(&:nil?)

      delta = self.class.score_difference(stored, actual)
      distribution[[missing.empty? ? 'complete' : 'partial', *delta]] += 1
    end

    def discrepancy(match, stored, actual, **context)
      {
        id: match.external_id,
        home: match.home_team.name,
        away: match.away_team.name,
        starts_at: match.starts_at,
        stored: stored,
        individual: actual,
        status: context.fetch(:status),
        missing_positions: context.fetch(:missing),
        bonus_status: context.fetch(:bonus_status)
      }
    end

    def build_report(counts, bonus_counts, distribution, details)
      {
        counts: tally(counts, %i[matching partial_matching missing_team_score individual_exceeds team_exceeds
                                 mixed_difference]),
        discrepancies: sorted_details(details).first(100),
        discrepancy_count: details.size,
        bonus_counts: tally(bonus_counts, %i[exact bonus_consistent partial_plausible unresolved missing_team_score]),
        difference_distribution: difference_distribution(distribution)
      }
    end

    def difference_distribution(distribution)
      distribution.sort_by { |key, count| [-count, key] }
                  .map { |(scope, home, away), count| { scope: scope, home: home, away: away, count: count } }
    end

    def tally(counts, keys)
      keys.index_with { |key| counts[key] }
    end

    def sorted_details(details)
      details.sort_by { |row| [row[:starts_at] || Time.at(0).utc, row[:id].to_s] }.reverse
    end
  end
end
