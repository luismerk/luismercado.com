module Apa
  class HistoryIntegrityController < BaseController
    before_action :require_administrator

    def show
      render json: HistoryIntegrity.new(owner: current_user).call.merge(
        completeness: HistoryCompleteness.new(owner: current_user).call, reconciliation: HistoryScoreReconciliation.new(owner: current_user).call, temporal: HistoryTemporalAudit.new(owner: current_user).call
      )
    end
  end
end
