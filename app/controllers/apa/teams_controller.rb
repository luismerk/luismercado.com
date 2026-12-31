module Apa
  class TeamsController < BaseController
    wrap_parameters false

    def index
      teams = current_user.teams.includes(:team_players).order(:name)
      render json: { teams: teams.map { |team| serialize_team(team) } }
    end

    def create
      unless request.media_type == 'application/json'
        return render json: { error: 'Send a JSON roster.' },
                      status: :unsupported_media_type
      end

      input = request.request_parameters
      unless request.query_parameters.empty? && input.keys.sort == %w[confirmed roster] && input['confirmed'] == true
        return render json: { error: "Confirm that you are authorized to retain your own team's roster." },
                      status: :unprocessable_content
      end

      roster = Rosters::ManualProvider.new(input['roster']).fetch_roster.to_h
      team = current_user.teams.transaction do
        record = current_user.teams.create!(name: roster.fetch(:team_name))
        roster.fetch(:players).each { |player| record.team_players.create!(player) }
        record
      end
      render json: { team: serialize_team(team), saved: true }, status: :created
    rescue Rosters::Snapshot::Invalid => e
      render json: { error: e.message }, status: :unprocessable_content
    rescue ActiveRecord::RecordNotUnique, ActiveRecord::RecordInvalid
      render json: { error: 'Unable to save this team. The name may already be in use.' },
             status: :unprocessable_content
    end

    private

    def serialize_team(team)
      { id: team.id, name: team.name, players: team.team_players.sort_by(&:id).map do |player|
        { id: player.id, name: player.name, skill_level: player.skill_level }
      end }
    end
  end
end
