module Apa
  class ConfiguredConnectionsController < BaseController
    wrap_parameters false
    before_action :require_configured_access
    rate_limit to: 3, within: 1.minute, by: -> { current_user.id },
      store: ActiveSupport::Cache::MemoryStore.new,
      with: -> { render json: { error: "Wait about one minute before refreshing APA data." }, status: :too_many_requests }

    def teams
      return render json: { error: "Send JSON." }, status: :unsupported_media_type unless request.media_type == "application/json"
      unless request.query_parameters.empty? && request.request_parameters.empty?
        return render json: { error: "Unexpected connection parameters." }, status: :unprocessable_entity
      end

      teams = ConfiguredConnection.new.teams_for(current_user).select { |team| team[:format] == "EIGHT" }
      render json: { source: "apa_configured", teams: teams, roster_enabled: ConfiguredConnection.roster_enabled?, saved: false }
    end

    def roster
      return render json: { error: "Send JSON." }, status: :unsupported_media_type unless request.media_type == "application/json"
      input = request.request_parameters
      unless request.query_parameters.empty? && input.keys == ["roster"] &&
          input["roster"].is_a?(Hash) && input["roster"].keys == ["team_id"]
        return render json: { error: "Select one of your teams." }, status: :unprocessable_entity
      end

      roster = ConfiguredConnection.new.roster_for(current_user, team_id: input["roster"]["team_id"])
      render json: { roster: roster, saved: false }
    end

    rescue_from TemporaryConnection::Disabled do
      render json: { error: "APA API access for this feature is not configured." }, status: :service_unavailable
    end
    rescue_from TemporaryConnection::ForbiddenTeam do
      render json: { error: "Choose one of your own 8-ball teams." }, status: :forbidden
    end
    rescue_from TemporaryConnection::InvalidToken, TemporaryConnection::RejectedToken do
      render json: { error: "The configured APA API credential was rejected. Contact the dashboard administrator." }, status: :bad_gateway
    end
    rescue_from TemporaryConnection::ExpiredToken do
      render json: { error: "APA reports that the configured credential has expired. Update the AWS credential before refreshing." }, status: :bad_gateway
    end
    rescue_from TemporaryConnection::Throttled do
      render json: { error: "APA is rate limiting requests. Wait before refreshing." }, status: :too_many_requests
    end
    rescue_from TemporaryConnection::UnexpectedResponse, TemporaryConnection::Unavailable do
      render json: { error: "APA did not return the expected data. Try again later." }, status: :bad_gateway
    end

    private

    def require_configured_access
      return render json: { error: "APA connection unavailable." }, status: :not_found unless ConfiguredConnection.allowed?(current_user)
      if Rails.env.production? && !request.ssl?
        render json: { error: "HTTPS required." }, status: :forbidden
      end
    end
  end
end
