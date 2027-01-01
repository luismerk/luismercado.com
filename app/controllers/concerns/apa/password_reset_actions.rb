module Apa
  module PasswordResetActions
    extend ActiveSupport::Concern

    included do
      before_action -> { response.headers['Referrer-Policy'] = 'same-origin' }
      before_action :limit_reset_request, only: :request_reset
      before_action :limit_reset_redemption, only: :update
    end

    def new
      render 'apa/password_resets/new'
    end

    def request_reset
      PasswordResetRequestJob.perform_later(params[:email_address].to_s.first(254), pool_reset?)
      redirect_to '/forgot-password', status: :see_other,
                                      notice: 'If an eligible account exists, a reset link will be sent.'
    end

    def edit
      render 'apa/password_resets/edit'
    end

    def update
      @token = params[:token].to_s
      user = PasswordReset.redeem!(token: @token, password: params[:password].to_s,
                                   password_confirmation: params[:password_confirmation].to_s, pool: pool_reset?)
      begin
        PasswordResetDelivery.call(user: user, pool: pool_reset?)
      rescue InvitationDelivery::DeliveryError
        Rails.logger.warn('Password change notification delivery failed')
      end
      redirect_to '/login', status: :see_other, notice: 'Password updated. Sign in to continue.'
    rescue PasswordReset::InvalidToken
      @token = nil
      flash.now[:alert] = 'This reset link is invalid, expired, or already used.'
      render 'apa/password_resets/edit', status: :unprocessable_content
    rescue ActiveRecord::RecordInvalid
      flash.now[:alert] = 'Choose a password of at least 12 characters (maximum 72 bytes) and confirm it.'
      render 'apa/password_resets/edit', status: :unprocessable_content
    end
    private

    def limit_reset_request
      limit_reset_attempts('request', 5, 15.minutes)
    end

    def limit_reset_redemption
      limit_reset_attempts('redeem', 10, 3.minutes)
    end

    def limit_reset_attempts(scope, limit, window)
      return if PasswordResetLimit.allow?(scope: scope, identity: request.remote_ip, limit: limit, window: window)

      render plain: 'Too many password reset attempts. Try again later.', status: :too_many_requests
    end
  end
end
