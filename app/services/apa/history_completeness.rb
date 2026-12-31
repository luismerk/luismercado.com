module Apa
  class HistoryCompleteness
    def initialize(owner:)
      @owner = owner
    end

    def call
      matches = HistoryTeamMatch.where(session_id: HistorySession.where(owner: @owner).select(:id))
      positions = HistoryPlayerMatch.where(team_match_id: matches.select(:id)).pluck(:team_match_id,
                                                                                     :position).group_by(&:first)
      counts = Hash.new(0)
      failures = Hash.new(0)
      partials = []
      now = Time.current
      matches.includes(:home_team, :away_team).find_each do |match|
        present = (positions[match.id] || []).map(&:last).uniq
        status = self.class.classify(match, present, now: now)
        counts[status] += 1
        failures[match.scores_failure] += 1 if status == :failed
        if status == :partial
          partials << { id: match.external_id, home: match.home_team.name, away: match.away_team.name,
                        starts_at: match.starts_at, missing_positions: (1..5).to_a - present }
        end
      end
      { counts: %i[complete partial bye future failed awaiting_import past_unscored unknown_date].to_h do |key|
        [key, counts[key]]
      end,
        failures: failures, partial_matches: partials.sort_by { |row| row[:id].to_s }.first(100) }
    end

    def self.classify(match, positions, now:)
      return positions.sort == (1..5).to_a ? :complete : :partial if match.scores_imported_at
      return :bye if match.bye? && positions.empty?

      scored = !match.home_points.nil? && !match.away_points.nil?
      return :future if !scored && match.starts_at && match.starts_at > now
      return :failed if match.scores_failure.present?
      return :awaiting_import if scored
      return :unknown_date unless match.starts_at

      :past_unscored
    end
  end
end
