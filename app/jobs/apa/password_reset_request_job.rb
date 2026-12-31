module Apa
  class PasswordResetRequestJob < ActiveJob::Base
    self.log_arguments = false

    def perform(email_address, pool)
      user = User.find_by(email_address: email_address)
      return unless user && (!pool || user.practice_only?)

      PasswordResetDelivery.call(user: user, pool: pool, token: PasswordReset.issue(user))
    rescue InvitationDelivery::DeliveryError
      Rails.logger.warn('Password reset email delivery failed')
    end
  end
end
