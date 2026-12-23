module Apa
  # Normalizes community-reported match fields; live contract not yet verified.
  class ScheduleProjection
    def self.call(rows, team_id:)
      unless rows.is_a?(Array) && rows.length <= 200
        raise TemporaryConnection::UnexpectedResponse, "Unsupported APA schedule."
      end
      matches = rows.map do |row|
        unless row.is_a?(Hash) && row["id"].present? &&
            [row.dig("home", "id"), row.dig("away", "id")].compact.map(&:to_s).include?(team_id.to_s)
          raise TemporaryConnection::UnexpectedResponse, "Unsupported APA match."
        end
        start = row["startTime"]
        {
          external_id: row.fetch("id").to_s,
          week: row["week"],
          starts_at: start.present? ? Time.iso8601(start).iso8601 : nil,
          status: row["status"],
          home: side(row["home"]),
          away: side(row["away"]),
          venue: row.dig("location", "name"),
          scored: row["isScored"]
        }
      end
      if matches.map { |match| match[:external_id] }.uniq.length != matches.length
        raise TemporaryConnection::UnexpectedResponse, "Duplicate APA matches."
      end
      matches
    rescue ArgumentError, TypeError
      raise TemporaryConnection::UnexpectedResponse, "Unsupported APA schedule."
    end

    def self.side(row)
      return nil if row.nil?
      { external_id: row.fetch("id").to_s, name: row.fetch("name") }
    end
    private_class_method :side
  end
end
