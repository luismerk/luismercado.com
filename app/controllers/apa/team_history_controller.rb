module Apa
  class TeamHistoryController < BaseController
    wrap_parameters false

    def index
      teams = current_user.teams.includes(:team_session_results).order(:name)
      render json: { teams: teams.map { |team| serialize_team(team) } }
    end

    def create
      unless request.media_type == 'application/json'
        return render json: { error: 'Send JSON session results.' },
                      status: :unsupported_media_type
      end

      input = request.request_parameters
      unless request.query_parameters.empty? && input.keys.sort == %w[confirmed history] && input['confirmed'] == true
        return render json: { error: 'Confirm authorized retention of team history.' }, status: :unprocessable_content
      end

      history = input['history']
      fields = %w[division_rank matches_played matches_tied matches_won season session_points team_id team_name year]
      unless history.is_a?(Hash) && history.keys.sort == fields && valid_types?(history)
        return render json: { error: 'Enter a team, year, season and valid numeric results.' },
                      status: :unprocessable_content
      end

      team = current_user.teams.find_by(id: history['team_id']) if history['team_id']
      return render json: { error: 'Team not found.' }, status: :not_found if history['team_id'] && !team

      result = Team.transaction do
        team ||= current_user.teams.create!(name: history['team_name'].strip)
        team.team_session_results.create!(history.except('team_id', 'team_name'))
      end
      render json: { team: serialize_team(team.reload), result: serialize_result(result) }, status: :created
    rescue ActiveRecord::RecordNotUnique, ActiveRecord::RecordInvalid
      render json: { error: 'Unable to save results. Check values and whether the team/session already exists.' },
             status: :unprocessable_content
    end

    private

    def valid_types?(history)
      id = history['team_id']
      name = history['team_name']
      team_valid = (id.is_a?(Integer) && id.positive? && name.nil?) ||
                   (id.nil? && name.is_a?(String) && name.strip.length.between?(1, 80) && !name.match?(/[[:cntrl:]]/))
      team_valid && history['year'].is_a?(Integer) && TeamSessionResult::SEASONS.include?(history['season']) &&
        %w[session_points matches_played matches_won matches_tied division_rank].all? do |key|
          history[key].nil? || (history[key].is_a?(Integer) && history[key].between?(0, 100_000))
        end
    end

    def serialize_team(team)
      { id: team.id, name: team.name, sessions: team.team_session_results.sort_by { |row| [-row.year, -TeamSessionResult::SEASONS.index(row.season)] }.map { |row| serialize_result(row) } }
    end

    def serialize_result(result)
      result.as_json(only: %i[id year season session_points matches_played matches_won matches_tied division_rank]).merge(
        'matches_lost' => result.matches_lost, 'win_rate' => result.win_rate, 'source' => 'manual'
      )
    end
  end
end
