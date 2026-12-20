module Apa
  class TemporaryConnectionsController < BaseController
    wrap_parameters false
    before_action :require_temporary_connection
    rate_limit to: 3, within: 1.minute, by: -> { current_user.id },
      store: ActiveSupport::Cache::MemoryStore.new,
      with: -> { render json: { error: "Wait before making another temporary connection." }, status: :too_many_requests }

    def create
      unless request.media_type == "application/json"
        return render json: { error: "Send a JSON request." }, status: :unsupported_media_type
      end

      # No URL/query-string credentials or caller-controlled upstream operation.
      input = request.request_parameters
      unless request.query_parameters.empty? && input.keys.sort == %w[confirmed temporary_token] && input["confirmed"] == true
        return render json: { error: "Confirm authorized personal use and send a temporary token." }, status: :unprocessable_entity
      end

      teams = TemporaryConnection.new.fetch_teams(token: input["temporary_token"])
      render json: { source: "apa_temporary", teams: teams, saved: false }
    rescue TemporaryConnection::InvalidToken, TemporaryConnection::RejectedToken => error
      render json: { error: error.message }, status: :unprocessable_entity
    rescue TemporaryConnection::Throttled => error
      render json: { error: error.message }, status: :too_many_requests
    rescue TemporaryConnection::UnexpectedResponse, TemporaryConnection::Unavailable => error
      render json: { error: error.message }, status: :bad_gateway
    end

    private

    def require_temporary_connection
      return render json: { error: "Temporary APA connection is disabled." }, status: :not_found unless TemporaryConnection.enabled?
      return render json: { error: "Administrator access required." }, status: :forbidden unless current_user.admin?
      if Rails.env.production? && !request.ssl?
        render json: { error: "HTTPS required." }, status: :forbidden
      end
    end
  end
end
