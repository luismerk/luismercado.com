module Pool
  class BaseController < ApplicationController
    layout 'pool'
    before_action :prevent_caching
    before_action :require_authentication

    helper_method :current_user

    private

    def current_login_session
      return @current_login_session if defined?(@current_login_session)

      @current_login_session = Apa::LoginSession.active_for(cookies.encrypted[:pool_session])
    end

    def current_user
      current_login_session&.user
    end

    def require_authentication
      return if current_user

      redirect_to pool_login_path
    end

    def prevent_caching
      response.headers['Cache-Control'] = 'private, no-store'
    end
  end
end
