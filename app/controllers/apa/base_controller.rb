module Apa
  class BaseController < ApplicationController
    layout 'apa'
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

    helper_method :current_user, :temporary_authorization_mode

    # Encrypted, host-only cookie bound to the current revocable login session.
    # The credential is never rendered into HTML or returned in API JSON.
    def temporary_authorization_state
      return {} unless current_user&.admin? && TemporaryConnection.enabled?

      value = cookies.encrypted[:apa_temporary_authorization]
      value.is_a?(Hash) && value['login_session_id'] == current_login_session.id ? value : {}
    end

    def temporary_authorization_mode
      state = temporary_authorization_state
      return 'temporary' if state['token'].is_a?(String) && state['token'].present?

      state['replacement_required'] == true ? 'replacement_required' : 'configured'
    end

    def temporary_authorization
      temporary_authorization_state['token']
    end

    def remember_temporary_authorization(token: nil, replacement_required: false)
      cookies.encrypted[:apa_temporary_authorization] = {
        value: { 'login_session_id' => current_login_session.id, 'token' => token,
                 'replacement_required' => replacement_required },
        expires: current_login_session.expires_at, httponly: true,
        secure: Rails.env.production?, same_site: :strict, path: '/'
      }
      true
    rescue ActionDispatch::Cookies::CookieOverflow
      forget_temporary_authorization
      false
    end

    def forget_temporary_authorization
      cookies.delete(:apa_temporary_authorization, path: '/', secure: Rails.env.production?, same_site: :strict)
    end

    def require_authentication
      return if current_user

      if request.path.start_with?('/api/')
        render json: { error: 'Authentication required' }, status: :unauthorized
      else
        redirect_to apa_login_path
      end
    end

    # Deny practice-only accounts by default. Only explicit controller actions
    # may opt out, so future captain endpoints do not accidentally grant access.
    def require_captain_access
      return unless current_user&.practice_only?

      if request.path.start_with?('/api/')
        render json: { error: 'Practice-only account' }, status: :forbidden
      else
        redirect_to '/practice'
      end
    end

    def require_captain_tools
      return if current_user&.captain_tools?

      render json: { error: 'Captain access required.' }, status: :forbidden
    end

    def require_administrator
      return if current_user&.admin?

      render json: { error: 'Administrator access required.' }, status: :forbidden
    end

    def prevent_caching
      response.headers['Cache-Control'] = 'private, no-store'
    end
  end
end
