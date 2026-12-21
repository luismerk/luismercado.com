module Apa
  class BaseController < ApplicationController
    layout "apa"
    before_action :prevent_caching
    before_action :require_authentication
    before_action :require_captain_access

    private

    def current_login_session
      return @current_login_session if defined?(@current_login_session)

      @current_login_session = LoginSession.active_for(cookies.encrypted[:apa_session])
    end

    def current_user
      current_login_session&.user
    end

    helper_method :current_user

    def require_authentication
      return if current_user

      if request.path.start_with?("/api/")
        render json: { error: "Authentication required" }, status: :unauthorized
      else
        redirect_to apa_login_path
      end
    end

    # Deny practice-only accounts by default. Only explicit controller actions
    # may opt out, so future captain endpoints do not accidentally grant access.
    def require_captain_access
      return unless current_user&.practice_only?

      if request.path.start_with?("/api/")
        render json: { error: "Practice-only account" }, status: :forbidden
      else
        redirect_to "/practice"
      end
    end

    def prevent_caching
      response.headers["Cache-Control"] = "private, no-store"
    end
  end
end
