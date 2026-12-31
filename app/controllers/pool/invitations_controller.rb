module Pool
  class InvitationsController < BaseController
    skip_before_action :require_authentication
    # Keep cross-origin referrers private without forcing an opaque Origin on
    # same-origin HTML form POSTs. Rails must still verify the CSRF token and Origin.
    before_action -> { response.headers['Referrer-Policy'] = 'same-origin' }
    rate_limit to: 10, within: 3.minutes, only: :create,
               store: ActiveSupport::Cache::MemoryStore.new,
               with: lambda {
                 render plain: 'Too many activation attempts. Try again later.', status: :too_many_requests
               }

    def new; end

    def create
      @token = params[:token].to_s
      Apa::Invitation.redeem!(token: @token, password: params[:password].to_s,
                              password_confirmation: params[:password_confirmation].to_s, required_role: :practice_only)
      redirect_to pool_login_path, status: :see_other, notice: 'Your account is ready. Sign in to continue.'
    rescue Apa::Invitation::InvalidInvitation
      @token = nil
      flash.now[:alert] = 'This invitation is invalid, expired, or already used.'
      render :new, status: :unprocessable_content
    rescue ActiveRecord::RecordInvalid
      flash.now[:alert] = 'Choose a password of at least 12 characters (maximum 72 bytes) and confirm it.'
      render :new, status: :unprocessable_content
    end
  end
end
