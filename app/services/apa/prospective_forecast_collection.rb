module Apa
  # Primary prospective cohort: best lineup, expected points, verified skills.
  class ProspectiveForecastCollection
    WINDOW = 24.hours

    def initialize(owner:, capture: ProspectiveForecastCapture.new(owner: owner))
      @owner = owner
      @capture = capture
    end

    def call
      return [] unless ENV['APA_FORECAST_COLLECTION_ENABLED'] == 'true' && @owner.captain_tools?

      now = Time.current
      Array(@owner.reload.league_snapshot&.teams).flat_map do |team|
        next [] unless team['in_latest_sync'] == true

        Array(team.dig('schedule', 'matches')).filter_map do |match|
          start = begin
            Time.iso8601(match['starts_at'].to_s)
          rescue StandardError
            nil
          end
          next unless start && start > now && start <= now + WINDOW
          next if match['scored'] == true || match['scores'].present? || match['status'] == 'COMPLETED'

          collect(team['external_id'], match['external_id'])
        end
      end
    end

    private

    def collect(team_id, match_id)
      snapshot = @capture.call(team_external_id: team_id, match_external_id: match_id,
                               strategy: 'points', allow_conditional: false)
      { team_external_id: team_id, match_external_id: match_id,
        status: snapshot ? 'captured' : 'insufficient_evidence' }
    rescue ProspectiveForecastCapture::Ineligible
      { team_external_id: team_id, match_external_id: match_id, status: 'ineligible' }
    rescue ProspectiveForecastRunner::Unavailable
      { team_external_id: team_id, match_external_id: match_id, status: 'runtime_unavailable' }
    end
  end
end
