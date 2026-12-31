module Apa
  class HistoryTemporalAudit
    def initialize(owner:)
      @owner = owner
    end

    def call(now: Time.current)
      matches = HistoryTeamMatch.where(session_id: HistorySession.where(owner: @owner).select(:id)).includes(:session,
                                                                                                             :home_team, :away_team).to_a
      rows = HistoryPlayerMatch.where(team_match_id: matches.map(&:id)).includes(home_membership: :player,
                                                                                 away_membership: :player).group_by(&:team_match_id)
      entries = matches.map do |match|
        scores = rows.fetch(match.id, [])
        { id: match.external_id, session: match.session.name, session_id: match.session.external_id,
          home: match.home_team.name, away: match.away_team.name, starts_at: match.starts_at,
          imported_at: match.scores_imported_at, positions: scores.size,
          failure: match.bye? && scores.empty? ? nil : match.scores_failure, team_points: [match.home_points, match.away_points],
          signature: self.class.signature(scores) }
      end
      scored = entries.select { |entry| entry[:positions] > 0 }
      same_id = entries.group_by { |entry| entry[:id] }.values.select { |group| group.size > 1 }
      same_scores = scored.group_by { |entry| entry[:signature] }.values.select { |group| group.size > 1 }
      future = scored.select { |entry| entry[:starts_at] && entry[:starts_at] > now }
      future_session = matches.select do |match|
        match.session.year > now.year && rows.fetch(match.id, []).any?
      end.map(&:id)
      before_start = scored.select do |entry|
        entry[:starts_at] && entry[:imported_at] && entry[:imported_at] < entry[:starts_at]
      end
      public_entry = ->(entry) { entry.except(:signature) }
      { counts: { repeated_match_ids: same_id.size, identical_score_groups: same_scores.size,
                  future_scored: future.size, future_session_scored: future_session.size, imported_before_start: before_start.size },
        repeated_match_ids: same_id.first(100).map { |group| group.map(&public_entry) },
        identical_score_groups: same_scores.first(100).map { |group| group.map(&public_entry) },
        future_scored: future.first(100).map(&public_entry),
        future_session_scored: matches.zip(entries).select do |match, _|
          future_session.include?(match.id)
        end.first(100).map { |_, entry| public_entry.call(entry) },
        imported_before_start: before_start.first(100).map(&public_entry),
        failed_matches: entries.select { |entry| entry[:failure].present? }.first(100).map(&public_entry) }
    end

    def self.signature(scores)
      scores.map do |row|
        sides = [[row.home_membership.player.alias_external_id.to_s, row.home_skill_level, row.home_points, row.home_racks],
                 [row.away_membership.player.alias_external_id.to_s, row.away_skill_level, row.away_points,
                  row.away_racks]]
        [row.position, sides.sort_by(&:first)]
      end.sort_by(&:first)
    end
  end
end
