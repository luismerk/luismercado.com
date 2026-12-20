module Apa
  class PracticeMatchesController < BaseController
    wrap_parameters false
    rescue_from ActiveRecord::RecordNotFound do
      render json: { error: "Practice match or game not found." }, status: :not_found
    end
    rescue_from PracticeScoring::Invalid, ActiveRecord::RecordInvalid do |error|
      render json: { error: error.message }, status: :unprocessable_entity
    end
    rescue_from PracticeScoring::Conflict do |error|
      render json: { error: error.message }, status: :conflict
    end

    def index
      matches = current_user.practice_matches.includes(:practice_games).order(played_on: :desc, id: :desc)
      render json: { matches: matches.map { |match| serialize(match) } }
    end

    def create
      return unless json_request?
      match = current_user.practice_matches.create!(PracticeScoring.metadata(request.request_parameters))
      render json: { match: serialize(match) }, status: :created
    end

    def update
      return unless json_request?
      match = current_user.practice_matches.find(params[:id])
      PracticeScoring.new(match).apply!(request.request_parameters)
      render json: { match: match.destroyed? ? nil : serialize(match), id: match.id }
    end

    private

    def json_request?
      if request.media_type != "application/json"
        render json: { error: "Send JSON practice data." }, status: :unsupported_media_type
        return false
      end
      unless request.query_parameters.empty? && request.request_parameters.is_a?(Hash)
        render json: { error: "Send practice data in the request body." }, status: :unprocessable_entity
        return false
      end
      true
    end

    def serialize(match)
      match.as_json(only: %i[id opponent_name played_on player_race_to opponent_race_to revision manually_finished] + PracticeMatch::COUNTERS).merge(
        scores: match.scores, finished: match.finished?, winner: match.winner,
        games: match.practice_games.map { |game| game.as_json(only: %i[id game_number winner] + PracticeMatch::COUNTERS) }
      )
    end
  end
end
