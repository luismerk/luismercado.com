module Apa
  module Rosters
    # User-supplied spreadsheet rows, not an APA wire format. No external calls.
    class PastedProvider
      MAX_BYTES = 4096

      def initialize(input)
        @input = input
      end

      def fetch_roster
        unless @input.is_a?(Hash) && @input.keys.sort == %w[pasted_rows team_name]
          raise Snapshot::Invalid, "Enter a team name and pasted roster rows."
        end

        rows = @input["pasted_rows"]
        unless rows.is_a?(String) && rows.bytesize.between?(1, MAX_BYTES)
          raise Snapshot::Invalid, "Paste up to eight player rows."
        end

        lines = rows.split(/\r\n|\n|\r/, -1).reject { |row| row.strip.empty? }
        unless lines.length.between?(1, Snapshot::MAX_PLAYERS)
          raise Snapshot::Invalid, "Paste between one and eight player rows."
        end

        players = lines.map.with_index(1) do |row, index|
          columns = row.split("\t", -1)
          unless columns.length.between?(1, 2)
            raise Snapshot::Invalid, "Row #{index} must contain a name and optional tab-separated skill level."
          end

          name, skill = columns
          skill = skill&.strip
          unless skill.nil? || skill.empty? || skill.match?(/\A[2-7]\z/)
            raise Snapshot::Invalid, "Row #{index} skill level must be 2–7 or blank."
          end

          { "name" => name, "skill_level" => skill.present? ? skill.to_i : nil }
        end

        ManualProvider.new({ "team_name" => @input["team_name"], "players" => players }).fetch_roster
      end
    end
  end
end
