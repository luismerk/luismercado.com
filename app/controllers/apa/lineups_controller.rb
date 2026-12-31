module Apa
  class LineupsController < BaseController
    before_action :require_captain_tools

    def index
      team = current_user.teams.find_by(id: params[:team_id])
      return render json: { error: 'Team not found.' }, status: :not_found unless team

      players = team.team_players.order(:id).limit(Lineups::Planner::MAX_ROSTER + 1).to_a
      if players.size > Lineups::Planner::MAX_ROSTER
        return render json: { error: 'This roster exceeds the supported open 8-ball roster size.' },
                      status: :unprocessable_content
      end

      render json: {
        team: { id: team.id, name: team.name, players: players.map do |player|
          { id: player.id, name: player.name, skill_level: player.skill_level }
        end },
        combinations: Lineups::Planner.new(players: players).combinations
      }
    end
  end
end
