module Apa
  class PredictionDatasetsController < BaseController
    before_action :require_administrator

    def show
      snapshot = LeagueSnapshot.find_by(owner: current_user)
      roster = Array(snapshot&.teams).reject { |team| team['in_latest_sync'] == false }.map do |team|
        { external_id: team['external_id'], name: team['name'], players: Array(team['players']).map do |player|
          player.slice('name', 'alias_external_id', 'skill_level')
        end }
      end
      stored_players = HistoryPlayer.where(owner: current_user).pluck(:alias_external_id, :name).map do |alias_id, name|
        { alias_external_id: alias_id, name: name }
      end
      evidence = HistoryEvidence.new(owner: current_user)
      broad = evidence.call(all: true)
      focused = evidence.call(all: true, focused: true)
      render json: broad.merge(roster: roster, stored_players: stored_players,
                               prospective_forecasts: ProspectiveForecastReport.new(owner: current_user).call,
                               focused_history_evidence: focused[:history_evidence], focused_coverage: focused[:coverage])
    end
  end
end
