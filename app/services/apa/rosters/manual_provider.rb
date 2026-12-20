module Apa
  module Rosters
    # First data provider. A future authorized adapter can return the same
    # Snapshot after mapping its verified external response contract.
    class ManualProvider
      def initialize(input)
        @input = input
      end

      def fetch_roster
        unless @input.is_a?(Hash) && @input.size == 2 && @input.key?("players") && @input.key?("team_name")
          raise Snapshot::Invalid, "Enter a team name and players."
        end

        Snapshot.new(
          source: "manual",
          team_name: @input.fetch("team_name"),
          players: @input.fetch("players")
        )
      end
    end
  end
end
