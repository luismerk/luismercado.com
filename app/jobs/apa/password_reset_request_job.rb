module Apa
  class PasswordResetRequestJob < ActiveJob::Base
    self.log_arguments = false

    def perform(email_address, pool)
      user = User.find_by(email_address: email_address.strip.downcase)
      return unless user

      PasswordResetDelivery.call(user: user, pool: pool, token: PasswordReset.issue(user))
    rescue InvitationDelivery::DeliveryError => e
      Rails.logger.warn("Password reset email delivery failed: #{e.message}")
    end
  end
end
