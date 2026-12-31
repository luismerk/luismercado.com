module Apa
  class TeamStatisticsController < BaseController
    wrap_parameters false
    before_action :find_team

    def index
      snapshots = @team.team_stat_snapshots.includes(player_stat_snapshots: :team_player)
                       .order(recorded_on: :desc, id: :desc).limit(100)
      render json: { snapshots: snapshots.map { |snapshot| OwnTeamStatistics.serialize(snapshot) } }
    end

    def create
      unless request.media_type == 'application/json'
        return render json: { error: 'Send JSON statistics.' },
                      status: :unsupported_media_type
      end

      input = request.request_parameters
      unless request.query_parameters.empty? && input.keys.sort == %w[confirmed
                                                                      statistics] && input['confirmed'] == true
        return render json: { error: "Confirm authorized retention of your own team's statistics." },
                      status: :unprocessable_content
      end

      snapshot = OwnTeamStatistics.capture(team: @team, input: input['statistics'])
      render json: { snapshot: OwnTeamStatistics.serialize(snapshot), saved: true }, status: :created
    rescue OwnTeamStatistics::Invalid => e
      render json: { error: e.message }, status: :unprocessable_content
    end

    private

    def find_team
      @team = current_user.teams.find_by(id: params[:team_id])
      render json: { error: 'Team not found.' }, status: :not_found unless @team
    end
  end
end
