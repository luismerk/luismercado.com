module Apa
  class PredictionDatasetsController < BaseController
    def show
      snapshot = LeagueSnapshot.find_by(owner: current_user)
      roster = Array(snapshot&.teams).reject { |team| team["in_latest_sync"] == false }.map do |team|
        { external_id: team["external_id"], name: team["name"], players: Array(team["players"]).map { |player| player.slice("name", "alias_external_id", "skill_level") } }
      end
      stored_players = HistoryPlayer.where(owner: current_user).pluck(:alias_external_id, :name).map { |alias_id, name| { alias_external_id: alias_id, name: name } }
      render json: HistoryEvidence.new(owner: current_user).call(all: true).merge(roster: roster, stored_players: stored_players)
    end
  end
end
