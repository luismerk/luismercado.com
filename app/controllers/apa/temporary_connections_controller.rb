module Apa
  class TemporaryConnectionsController < BaseController
    wrap_parameters false
    before_action :require_temporary_connection
    before_action :require_roster_preview, only: :roster
    # Keep a bounded allowance per operation so testing the team list does not
    # consume the roster-preview allowance. Shared NGINX and upstream limits still apply.
    rate_limit to: 3, within: 1.minute, by: -> { "#{current_user.id}:#{action_name}" },
      store: ActiveSupport::Cache::MemoryStore.new,
      with: -> { render json: { error: "Wait before making another temporary #{action_name == "roster" ? "roster preview" : "team refresh"}.", code: "dashboard_throttled" }, status: :too_many_requests }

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
    rescue TemporaryConnection::ExpiredToken => error
      render json: { error: error.message, code: "credential_expired" }, status: :unprocessable_entity
    rescue TemporaryConnection::InvalidToken => error
      render json: { error: error.message, code: "credential_invalid" }, status: :unprocessable_entity
    rescue TemporaryConnection::RejectedToken => error
      render json: { error: error.message, code: "credential_rejected" }, status: :unprocessable_entity
    rescue TemporaryConnection::Throttled => error
      render json: { error: error.message, code: "apa_throttled" }, status: :too_many_requests
    rescue TemporaryConnection::UnexpectedResponse => error
      Rails.logger.info("APA temporary connection: unexpected_response action=#{action_name}")
      render json: { error: error.message, code: "apa_unexpected_response" }, status: :bad_gateway
    rescue TemporaryConnection::Unavailable => error
      Rails.logger.info("APA temporary connection: unavailable action=#{action_name}")
      render json: { error: error.message, code: "apa_unavailable" }, status: :bad_gateway
    end

    def roster
      unless request.media_type == "application/json"
        return render json: { error: "Send a JSON request." }, status: :unsupported_media_type
      end

      input = request.request_parameters
      unless request.query_parameters.empty? && input.keys.sort == %w[confirmed roster temporary_token] &&
          input["confirmed"] == true && input["roster"].is_a?(Hash) && input["roster"].keys == ["team_id"]
        return render json: { error: "Confirm authorized roster access and select your team." }, status: :unprocessable_entity
      end

      snapshot = TemporaryConnection.new.fetch_roster(token: input["temporary_token"], team_id: input["roster"]["team_id"])
      render json: { roster: snapshot.to_h, saved: false }
    rescue TemporaryConnection::Disabled => error
      render json: { error: error.message }, status: :not_found
    rescue TemporaryConnection::ForbiddenTeam => error
      render json: { error: error.message }, status: :forbidden
    rescue TemporaryConnection::ExpiredToken => error
      render json: { error: error.message, code: "credential_expired" }, status: :unprocessable_entity
    rescue TemporaryConnection::InvalidToken => error
      render json: { error: error.message, code: "credential_invalid" }, status: :unprocessable_entity
    rescue TemporaryConnection::RejectedToken => error
      render json: { error: error.message, code: "credential_rejected" }, status: :unprocessable_entity
    rescue TemporaryConnection::Throttled => error
      render json: { error: error.message, code: "apa_throttled" }, status: :too_many_requests
    rescue TemporaryConnection::UnexpectedResponse => error
      Rails.logger.info("APA temporary connection: unexpected_response action=#{action_name}")
      render json: { error: error.message, code: "apa_unexpected_response" }, status: :bad_gateway
    rescue TemporaryConnection::Unavailable => error
      Rails.logger.info("APA temporary connection: unavailable action=#{action_name}")
      render json: { error: error.message, code: "apa_unavailable" }, status: :bad_gateway
    end

    private

    def require_roster_preview
      unless TemporaryConnection.roster_enabled?
        render json: { error: "Temporary APA roster preview is disabled." }, status: :not_found
      end
    end

    def require_temporary_connection
      return render json: { error: "Temporary APA connection is disabled." }, status: :not_found unless TemporaryConnection.enabled?
      return render json: { error: "Administrator access required." }, status: :forbidden unless current_user.admin?
      if Rails.env.production? && !request.ssl?
        render json: { error: "HTTPS required." }, status: :forbidden
      end
    end
  end
end
