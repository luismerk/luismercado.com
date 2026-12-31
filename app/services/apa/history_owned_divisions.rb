module Apa
  class HistoryOwnedDivisions
    def initialize(owner:, connection:)
      @owner = owner
      @connection = connection
    end

    # Read-only discovery. Never infer division ownership from roster overlap.
    def call(token:, session_id:)
      @connection.fetch_history_leagues(token: token).flat_map do |league|
        @connection.fetch_history_divisions(token: token, league: league, session_id: session_id).map do |division_id|
          { league_external_id: league.fetch(:id).to_s, league_slug: league.fetch(:slug),
            session_external_id: session_id.to_s, division_external_id: division_id.to_s }
        end
      end.uniq
    end
  end
end
