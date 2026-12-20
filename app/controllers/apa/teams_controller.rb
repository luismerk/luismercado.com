module Apa
  class TeamsController < BaseController
    wrap_parameters false

    def index
      teams = current_user.teams.includes(:team_players).order(:name)
      render json: { teams: teams.map { |team| serialize_team(team) } }
    end

    def create
      return render json: { error: "Send a JSON roster." }, status: :unsupported_media_type unless request.media_type == "application/json"

      input = request.request_parameters
      unless request.query_parameters.empty? && [%w[confirmed roster], %w[confirmed roster team_id]].include?(input.keys.sort) && input["confirmed"] == true
        return render json: { error: "Confirm that you are authorized to retain your own team's roster." }, status: :unprocessable_entity
      end

      roster = Rosters::ManualProvider.new(input["roster"]).fetch_roster.to_h
      team = nil
      if input.key?("team_id")
        id = input["team_id"]
        unless id.is_a?(Integer) && id.between?(1, 2**63 - 1)
          return render json: { error: "Choose an existing team." }, status: :unprocessable_entity
        end
        team = current_user.teams.find_by(id: id)
        return render json: { error: "Team not found." }, status: :not_found unless team
      end

      team = current_user.teams.transaction do
        if team
          team.lock!
          if team.name != roster.fetch(:team_name) || team.team_players.exists?
            raise ActiveRecord::RecordInvalid.new(team)
          end
        else
          team = current_user.teams.create!(name: roster.fetch(:team_name))
        end
        roster.fetch(:players).each { |player| team.team_players.create!(player) }
        team
      end
      render json: { team: serialize_team(team), saved: true }, status: :created
    rescue Rosters::Snapshot::Invalid => error
      render json: { error: error.message }, status: :unprocessable_entity
    rescue ActiveRecord::RecordNotUnique, ActiveRecord::RecordInvalid
      render json: { error: "Unable to save this roster. Check the team name and whether it already has players." }, status: :unprocessable_entity
    end

    private

    def serialize_team(team)
      { id: team.id, name: team.name, players: team.team_players.sort_by(&:id).map do |player|
        { id: player.id, name: player.name, skill_level: player.skill_level }
      end }
    end
  end
end
