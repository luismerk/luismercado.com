module Apa
  class BaseController < ApplicationController
    layout "apa"
    before_action :prevent_caching
    before_action :require_authentication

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

    def prevent_caching
      response.headers["Cache-Control"] = "private, no-store"
    end
  end
end
