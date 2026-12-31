module Apa
  class PracticeMatchesController < BaseController
    skip_before_action :require_captain_access
    wrap_parameters false
    rescue_from ActiveRecord::RecordNotFound do
      render json: { error: 'Practice match or game not found.' }, status: :not_found
    end
    rescue_from PracticeScoring::Invalid, ActiveRecord::RecordInvalid do |error|
      render json: { error: error.message }, status: :unprocessable_content
    end
    rescue_from PracticeScoring::Conflict do |error|
      render json: { error: error.message }, status: :conflict
    end

    def index
      matches = current_user.practice_matches.includes(:practice_games).order(played_on: :desc, id: :desc)
      render json: { matches: matches.map do |match|
        serialize(match)
      end, practice_display_name: current_user.practice_display_name }
    end

    def update_preference
      return unless json_request?

      data = request.request_parameters
      name = data['practice_display_name']
      unless data.keys == ['practice_display_name'] && name.is_a?(String) && name.strip.length.between?(1,
                                                                                                        80) && !name.match?(/[[:cntrl:]]/)
        raise PracticeScoring::Invalid, 'Enter a valid display name.'
      end

      name = name.strip
      unless name.casecmp?(PracticeMatch::DEFAULT_PLAYER)
        matches = current_user.practice_matches
        games = PracticeGame.where(practice_match_id: matches.select(:id))
        if [matches, games].any? do |scope|
          scope.where('LOWER(player_name) = LOWER(?) OR LOWER(opponent_name) = LOWER(?)', name, name).exists?
        end
          raise PracticeScoring::Invalid, 'Choose a display name that is not already used by another practice player.'
        end
      end
      current_user.update!(practice_display_name: name)
      render json: { practice_display_name: current_user.practice_display_name }
    end

    def create
      return unless json_request?

      match = current_user.practice_matches.create!(PracticeScoring.metadata(scoring_input))
      render json: { match: serialize(match) }, status: :created
    end

    def update
      return unless json_request?

      match = current_user.practice_matches.find(params[:id])
      PracticeScoring.new(match).apply!(scoring_input)
      render json: { match: match.destroyed? ? nil : serialize(match), id: match.id }
    end

    private

    def scoring_input
      input = request.request_parameters.dup
      PracticeMatch::PLAYER_NAMES.each do |key|
        value = input[key]
        if value.is_a?(String) && (value.strip.casecmp?(current_user.practice_display_name) || value.strip.casecmp?(PracticeMatch::DEFAULT_PLAYER))
          input[key] = PracticeMatch::DEFAULT_PLAYER
        end
      end
      input
    end

    def json_request?
      if request.media_type != 'application/json'
        render json: { error: 'Send JSON practice data.' }, status: :unsupported_media_type
        return false
      end
      unless request.query_parameters.empty? && request.request_parameters.is_a?(Hash)
        render json: { error: 'Send practice data in the request body.' }, status: :unprocessable_content
        return false
      end
      true
    end

    def serialize(match)
      match.as_json(only: %i[id created_at player_name opponent_name game_type race_unit point_order played_on player_race_to opponent_race_to revision manually_finished track_scratches classification lag_winner_name] + PracticeMatch::LIVE_COUNTERS).merge(
        turn_durations: match.turn_durations, current_turn_started_at: match.current_turn_started_at, game_started: match.game_started?, half_inning: match.half_inning?, turn_start: match.turn_start, current_shooter: match.finished? || !match.game_started? ? nil : match.current_shooter,
        breaker: match.finished? ? nil : match.current_breaker, can_choose_breaker: !match.finished? && match.draft_empty? && match.automatic_breaker.nil?,
        scores: match.scores, points: match.points, race_scores: match.race_scores, finished: match.finished?, mixed_players: match.mixed_players?, winner: match.winner,
        games: match.practice_games.map do |game|
          game.as_json(only: %i[id game_number winner player_name opponent_name point_order finish_reason breaker turn_durations created_at half_inning] + PracticeMatch::LIVE_COUNTERS)
        end
      )
    end
  end
end
