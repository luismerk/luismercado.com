module Apa
  class PredictionDatasetsController < BaseController
    def show
      render json: HistoryEvidence.new(owner: current_user).call(all: true)
    end
  end
end
