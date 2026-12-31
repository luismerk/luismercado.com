require 'time'

module Apa
  # Community-reported match fields; live contract not yet verified.
  class ScheduleProjection
    def self.call(rows, team_id:)
      invalid! unless rows.is_a?(Array) && rows.length <= 200
      matches = rows.map do |row|
        invalid! unless row.is_a?(Hash)
        home = side(row['home'])
        away = side(row['away'])
        invalid! unless [home, away].compact.any? { |entry| entry[:external_id] == team_id.to_s }
        start = row['startTime']
        invalid! unless start.nil? || (start.is_a?(String) && start.match?(/(?:Z|[+-]\d{2}:\d{2})\z/))
        location = row['location']
        invalid! unless location.nil? || location.is_a?(Hash)
        week = row['week']
        invalid! unless week.nil? || (week.is_a?(Integer) && week >= 0)
        scored = row['isScored']
        invalid! unless [nil, true, false].include?(scored)
        {
          external_id: identifier(row['id']),
          week: week,
          starts_at: start && Time.iso8601(start).iso8601,
          status: optional_text(row['status'], 80),
          home: home,
          away: away,
          venue: optional_text(location&.fetch('name', nil), 200),
          scored: scored,
          scores: scores(row['results'])
        }
      end
      invalid! unless matches.map { |match| match[:external_id] }.uniq.length == matches.length
      matches
    rescue ArgumentError, TypeError
      invalid!
    end

    # Only publish complete, unambiguous score pairs.
    def self.scores(rows)
      return nil unless rows.is_a?(Array) && rows.size == 2

      pairs = rows.filter_map do |row|
        next unless row.is_a?(Hash) && row['points'].is_a?(Hash)

        side = row['homeAway'].to_s.downcase
        total = row['points']['total']
        next unless %w[home away].include?(side) && total.is_a?(Integer) && total >= 0

        [side, total]
      end.to_h
      pairs if pairs.keys.sort == %w[away home]
    end

    def self.side(row)
      return nil if row.nil?

      invalid! unless row.is_a?(Hash)
      { external_id: identifier(row['id']), name: optional_text(row['name'], 200) }
    end

    def self.identifier(value)
      invalid! unless (value.is_a?(Integer) || value.is_a?(String)) && value.to_s.match?(/\A[1-9][0-9]{0,19}\z/)
      value.to_s
    end

    def self.optional_text(value, limit)
      invalid! unless value.nil? || (value.is_a?(String) && value.length <= limit && !value.match?(/[[:cntrl:]]/))
      value
    end

    def self.invalid!
      raise TemporaryConnection::UnexpectedResponse, 'Unsupported APA schedule.'
    end
    private_class_method :scores, :side, :identifier, :optional_text, :invalid!
  end
end
