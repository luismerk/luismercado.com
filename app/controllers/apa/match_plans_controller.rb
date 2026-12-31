module Apa
  class MatchPlansController < BaseController
    before_action :require_captain_tools
    wrap_parameters false

    def show
      return missing unless scheduled_team

      plan = current_user.match_plans.find_by(team_external_id: params[:team_id], match_external_id: params[:match_id])
      render json: payload(plan)
    end

    def update
      unless request.media_type == 'application/json'
        return render json: { error: 'Send JSON.' },
                      status: :unsupported_media_type
      end

      input = request.request_parameters
      return invalid unless input.keys.sort == %w[availability lineup_player_ids required_player_ids]

      current_user.with_lock do
        team = scheduled_team
        return missing unless team

        plan = current_user.match_plans.find_or_initialize_by(team_external_id: params[:team_id],
                                                              match_external_id: params[:match_id])
        plan.assign_attributes(input.slice('availability', 'lineup_player_ids', 'required_player_ids'))
        return invalid unless plan.valid? && legal?(plan, team)

        plan.save!
        render json: payload(plan)
      end
    end

    private

    def scheduled_team
      current_user.league_snapshot&.teams&.find do |team|
        team['external_id'] == params[:team_id] &&
          Array(team.dig('schedule', 'matches')).any? { |match| match['external_id'] == params[:match_id] }
      end
    end

    def legal?(plan, team)
      players = team.fetch('players').select do |player|
        player['external_id'].present?
      end.index_by { |player| player['external_id'] }
      return false unless (plan.availability.keys | plan.required_player_ids | plan.lineup_player_ids).all? do |id|
        players.key?(id)
      end

      unavailable = plan.availability.select { |_, state| state == 'unavailable' }.keys
      return false if ((plan.required_player_ids | plan.lineup_player_ids) & unavailable).any?
      return true if plan.lineup_player_ids.empty?
      return false unless plan.lineup_player_ids.size == 5 && (plan.required_player_ids - plan.lineup_player_ids).empty?

      levels = plan.lineup_player_ids.map { |id| Lineups::Planner.planning_skill(players.fetch(id)['skill_level']) }
      levels.all? { |level| level.is_a?(Integer) && level.between?(2, 7) } &&
        levels.sum <= 23 && levels.count { |level| level >= 6 } <= 2
    end

    def payload(plan)
      { availability: plan&.availability || {}, required_player_ids: plan&.required_player_ids || [],
        lineup_player_ids: plan&.lineup_player_ids || [], updated_at: plan&.updated_at }
    end

    def missing
      render json: { error: 'Scheduled match not found.' }, status: :not_found
    end

    def invalid
      render json: { error: 'Invalid plan. Check the current roster, availability and lineup limits.' },
             status: :unprocessable_content
    end
  end
end
