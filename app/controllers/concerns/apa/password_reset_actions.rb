module Apa
  module PasswordResetActions
    extend ActiveSupport::Concern

    included do
      before_action -> { response.headers['Referrer-Policy'] = 'same-origin' }
      rate_limit to: 5, within: 15.minutes, only: :request_reset,
                 store: ActiveSupport::Cache::MemoryStore.new
      rate_limit to: 10, within: 3.minutes, only: :update,
                 store: ActiveSupport::Cache::MemoryStore.new
    end

    def new
      render 'apa/password_resets/new'
    end

    def request_reset
      user = User.find_by(email_address: params[:email_address].to_s)
      if user && (!pool_reset? || user.practice_only?)
        PasswordResetDelivery.call(user: user, pool: pool_reset?, token: PasswordReset.issue(user))
      end
      redirect_to '/forgot-password', status: :see_other,
                                      notice: 'If an eligible account exists, a reset link will be sent.'
    rescue InvitationDelivery::DeliveryError
      Rails.logger.warn('Password reset email delivery failed')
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
  end
end
