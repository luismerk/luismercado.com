module Apa
  class PlayerProfilesController < BaseController
    def show
      player = HistoryPlayer.find_by(owner: current_user, alias_external_id: params[:alias_id])
      return render json: { error: "No imported player profile yet." }, status: :not_found unless player

      memberships = HistoryMembership.where(player: player).includes(team: :session)
      evidence = HistoryEvidence.new(owner: current_user).call(teams: [{ "players" => [{ "alias_external_id" => player.alias_external_id }] }])
      scores = evidence.values.flat_map { |entry| entry[:scores] }.select { |score| score[:alias_external_id] == player.alias_external_id }
      render json: { name: player.name, alias_external_id: player.alias_external_id,
        memberships: memberships.map { |membership| { team_name: membership.team.name, team_external_id: membership.team.external_id,
          session_name: membership.team.session.name, session_external_id: membership.team.session.external_id } },
        scores: scores.sort_by { |score| score[:starts_at] || Time.at(0) }.reverse }
    end
  end
end
