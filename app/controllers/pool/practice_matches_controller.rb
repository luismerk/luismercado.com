module Pool
  class PracticeMatchesController < Apa::PracticeMatchesController
    def official_comparison
      snapshot = current_user.league_snapshot
      teams = (snapshot&.teams || []).filter_map do |team|
        statistics = team["player_statistics"]
        next unless team["format"] == "EIGHT" && statistics.is_a?(Hash)

        {
          team_id: team["external_id"], team_name: team["name"],
          synced_at: statistics["synced_at"],
          players: Array(statistics["players"]).map do |player|
            player.slice("name", "matches_played", "matches_won")
          end
        }
      end
      render json: { discipline: "eight_ball", teams: teams }
    end

    private

    def current_login_session
      return @current_login_session if defined?(@current_login_session)

      @current_login_session = Apa::LoginSession.active_for(cookies.encrypted[:pool_session])
    end
  end
end
