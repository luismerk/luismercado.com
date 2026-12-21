module Apa
  class TemporaryConnectionsController < BaseController
    wrap_parameters false
    before_action :require_temporary_connection
    before_action :require_roster_preview, only: :roster
    # Shared NGINX POST protection and upstream rate limits apply here.

    def create
      unless request.media_type == "application/json"
        return render json: { error: "Send a JSON request." }, status: :unsupported_media_type
      end

      # No URL/query-string credentials or caller-controlled upstream operation.
      input = request.request_parameters
      unless request.query_parameters.empty? && [%w[confirmed], %w[confirmed temporary_token]].include?(input.keys.sort) && input["confirmed"] == true
        return render json: { error: "Confirm authorized personal use and send a temporary token." }, status: :unprocessable_entity
      end

      token = input.key?("temporary_token") ? input["temporary_token"] : temporary_authorization
      return missing_authorization if token.nil?

      teams = TemporaryConnection.new.fetch_teams(token: token)
      remembered = input.key?("temporary_token") ? remember_temporary_authorization(token: token) : true
      render json: { source: "apa_temporary", teams: teams, saved: false, remembered: remembered }
    rescue TemporaryConnection::ExpiredToken => error
      remember_temporary_authorization(replacement_required: true)
      render json: { error: error.message, code: "credential_expired" }, status: :unprocessable_entity
    rescue TemporaryConnection::InvalidToken => error
      remember_temporary_authorization(replacement_required: true)
      render json: { error: error.message, code: "credential_invalid" }, status: :unprocessable_entity
    rescue TemporaryConnection::RejectedToken => error
      remember_temporary_authorization(replacement_required: true)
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
      unless request.query_parameters.empty? && [%w[confirmed roster], %w[confirmed roster temporary_token]].include?(input.keys.sort) &&
          input["confirmed"] == true && input["roster"].is_a?(Hash) && input["roster"].keys == ["team_id"]
        return render json: { error: "Confirm authorized roster access and select your team." }, status: :unprocessable_entity
      end

      token = input.key?("temporary_token") ? input["temporary_token"] : temporary_authorization
      return missing_authorization if token.nil?

      snapshot = TemporaryConnection.new.fetch_roster(token: token, team_id: input["roster"]["team_id"])
      render json: { roster: snapshot.to_h, saved: false }
    rescue TemporaryConnection::Disabled => error
      render json: { error: error.message }, status: :not_found
    rescue TemporaryConnection::ForbiddenTeam => error
      render json: { error: error.message }, status: :forbidden
    rescue TemporaryConnection::ExpiredToken => error
      remember_temporary_authorization(replacement_required: true)
      render json: { error: error.message, code: "credential_expired" }, status: :unprocessable_entity
    rescue TemporaryConnection::InvalidToken => error
      remember_temporary_authorization(replacement_required: true)
      render json: { error: error.message, code: "credential_invalid" }, status: :unprocessable_entity
    rescue TemporaryConnection::RejectedToken => error
      remember_temporary_authorization(replacement_required: true)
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

    def disconnect
      return render json: { error: "Send JSON." }, status: :unsupported_media_type unless request.media_type == "application/json"
      unless request.query_parameters.empty? && request.request_parameters.empty?
        return render json: { error: "Unexpected disconnect parameters." }, status: :unprocessable_entity
      end

      forget_temporary_authorization
      render json: { disconnected: true }
    end

    private

    def missing_authorization
      remember_temporary_authorization(replacement_required: true)
      render json: { error: "Enter an APA authorization token first.", code: "credential_missing" }, status: :unprocessable_entity
    end

    def require_roster_preview
      unless TemporaryConnection.roster_enabled?
        render json: { error: "Temporary APA roster preview is disabled." }, status: :not_found
      end
    end

    def require_temporary_connection
      return render json: { error: "Use manual APA synchronization." }, status: :not_found if ManualLeagueSync.enabled? && action_name != "disconnect"
      return render json: { error: "Temporary APA connection is disabled." }, status: :not_found unless TemporaryConnection.enabled?
      return render json: { error: "Administrator access required." }, status: :forbidden unless current_user.admin?
      if Rails.env.production? && !request.ssl?
        render json: { error: "HTTPS required." }, status: :forbidden
      end
    end
  end
end
