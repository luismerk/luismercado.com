module Pool
  class SessionsController < BaseController
    skip_before_action :require_authentication, only: %i[new create]
    rate_limit to: 10, within: 3.minutes, only: :create,
               store: ActiveSupport::Cache::MemoryStore.new,
               with: -> { render plain: 'Too many login attempts.', status: :too_many_requests }

    def new
      redirect_to pool_preview_path if current_user
    end

    def create
      password = params[:password].to_s
      if password.bytesize <= 72
        user = Apa::User.authenticate_by(email_address: params[:email_address].to_s,
                                         password: password)
      end
      if user
        current_login_session&.destroy!
        reset_session
        login_session, token = Apa::LoginSession.issue!(user)
        cookies.encrypted[:pool_session] = {
          value: token, expires: login_session.expires_at,
          httponly: true, secure: Rails.env.production?, same_site: :lax, path: '/'
        }
        redirect_to pool_preview_path, status: :see_other
      else
        flash.now[:alert] = 'Invalid email or password.'
        render :new, status: :unprocessable_content
      end
    end

    def destroy
      current_login_session&.destroy!
      cookies.delete(:pool_session, path: '/', secure: Rails.env.production?, same_site: :lax)
      reset_session
      redirect_to pool_login_path, status: :see_other
    end
  end
end
