module Apa
  module History
    # Application-owned contract, not an APA API response format.
    # The caller must establish source authorization and explicitly map each
    # normalized regular-session result to an existing local team ID.
    class Reconciliation
      class Invalid < StandardError; end

      MAX_ROWS = 500
      RANGE = {
        session_points: 0..100_000,
        matches_played: 0..10_000,
        matches_won: 0..10_000,
        matches_tied: 0..10_000,
        division_rank: 1..1000
      }.freeze
      FIELDS = RANGE.keys.freeze
      KEYS = (%i[team_id year season] + FIELDS).freeze

      def initialize(owner:)
        @owner = owner
      end

      # Read-only, bounded comparison. No name-based matching, implicit team
      # creation, persistence, or raw provider payloads.
      def call(rows:)
        raise Invalid, 'Invalid history batch.' unless rows.is_a?(Array) && rows.length <= MAX_ROWS

        rows.each { |row| validate!(row) }
        keys = rows.map { |row| key(row) }
        raise Invalid, 'Duplicate team session in history batch.' unless keys.uniq.length == keys.length

        ids = rows.map { |row| row.fetch(:team_id) }.uniq
        teams = @owner.teams.where(id: ids).pluck(:id)
        raise Invalid, 'Unknown team in history batch.' unless teams.sort == ids.sort

        # Query only the selected owner's local teams and requested years.
        existing = TeamSessionResult.where(team_id: teams, year: rows.map { |row| row.fetch(:year) }.uniq)
                                    .index_by { |result| [result.team_id, result.year, result.season] }

        rows.map { |row| compare(row, existing[key(row)]) }
      end

      private

      def key(row)
        row.values_at(:team_id, :year, :season)
      end

      def validate!(row)
        unless row.is_a?(Hash) && row.size == KEYS.size && KEYS.all? { |field| row.key?(field) } &&
               row[:team_id].is_a?(Integer) && row[:team_id].between?(1, (2**63) - 1) &&
               row[:year].is_a?(Integer) && row[:year].between?(1979, 2100) &&
               TeamSessionResult::SEASONS.include?(row[:season]) &&
               RANGE.all? { |field, range| row[field].nil? || (row[field].is_a?(Integer) && range.cover?(row[field])) }
          raise Invalid, 'Invalid team session fields.'
        end

        played, won, tied = row.values_at(:matches_played, :matches_won, :matches_tied)
        unless [played, won, tied].all?(&:nil?) ||
               (played && won && won <= played && (tied.nil? || tied <= played - won))
          raise Invalid, 'Invalid team match counts.'
        end
        return unless row.values_at(:session_points, :matches_played, :division_rank).all?(&:nil?)

        raise Invalid, 'Missing team session results.'
      end

      def compare(row, result)
        incoming = row.slice(*FIELDS)
        stored = result && FIELDS.to_h { |field| [field, result.public_send(field)] }
        differing = if stored
                      FIELDS.select do |field|
                        !stored[field].nil? && !incoming[field].nil? && stored[field] != incoming[field]
                      end
                    else
                      []
                    end
        missing_incoming = FIELDS.select { |field| incoming[field].nil? }
        missing_stored = stored ? FIELDS.select { |field| stored[field].nil? } : FIELDS

        status = if result.nil?
                   :new
                 elsif differing.any?
                   :conflict
                 elsif stored == incoming
                   :unchanged
                 else
                   :incomplete
                 end

        {
          team_id: row.fetch(:team_id), year: row.fetch(:year), season: row.fetch(:season),
          status: status, stored: stored, incoming: incoming,
          conflicting_fields: differing, unknown_incoming_fields: missing_incoming,
          unknown_stored_fields: missing_stored
        }
      end
    end
  end
end
