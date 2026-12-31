module Apa
  class SessionsController < BaseController
    skip_before_action :require_authentication, only: %i[new create]
    skip_before_action :require_captain_access
    rate_limit to: 10, within: 3.minutes, only: :create,
               store: ActiveSupport::Cache::MemoryStore.new,
               with: lambda {
                 render plain: 'Too many login attempts. Try again in a few minutes.', status: :too_many_requests
               }

    def new
      redirect_to(current_user.practice_only? ? '/practice' : apa_root_path) if current_user
    end

    def create
      password = params[:password].to_s
      if password.bytesize <= 72
        user = User.authenticate_by(email_address: params[:email_address].to_s,
                                    password: password)
      end
      if user
        current_login_session&.destroy!
        forget_temporary_authorization
        reset_session
        login_session, token = LoginSession.issue!(user)
        cookies.encrypted[:apa_session] = {
          value: token, expires: login_session.expires_at,
          httponly: true, secure: Rails.env.production?, same_site: :lax, path: '/'
        }
        redirect_to(user.practice_only? ? '/practice' : apa_root_path, status: :see_other)
      else
        flash.now[:alert] = 'Invalid email or password.'
        render :new, status: :unprocessable_content
      end
    end

    def destroy
      current_login_session&.destroy!
      cookies.delete(:apa_session, path: '/', secure: Rails.env.production?, same_site: :lax)
      forget_temporary_authorization
      reset_session
      redirect_to apa_login_path, status: :see_other
    end
  end
end
