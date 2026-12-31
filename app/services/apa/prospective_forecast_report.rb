module Apa
  class ProspectiveForecastReport
    LIMIT = 100

    def initialize(owner:)
      @owner = owner
    end

    def call
      snapshots = @owner.prediction_snapshots
      {
        enabled: ENV['APA_FORECAST_COLLECTION_ENABLED'] == 'true',
        total: snapshots.count,
        forecasts: snapshots.order(captured_at: :desc, id: :desc).limit(LIMIT).map do |snapshot|
          snapshot.as_json(only: %i[id team_external_id opponent_team_external_id match_external_id
                                    captured_at scheduled_start_at model_version strategy lineup_approach allow_conditional
                                    win_probability tie_probability loss_probability])
        end
      }
    end
  end
end
