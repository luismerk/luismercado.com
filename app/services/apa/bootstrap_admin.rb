require 'uri'
require 'securerandom'

module Apa
  class BootstrapAdmin
    class ConfigurationError < StandardError; end

    # Only expected email delivery errors are recoverable during deployment.
    # The transaction in call has already rolled back when this rescue runs.
    def self.call_on_deploy(email:, delivery: InvitationDelivery, report: ->(message) { warn(message) })
      call(email: email, delivery: delivery)
    rescue InvitationDelivery::DeliveryError => e
      report.call("APA administrator invitation not sent: #{e.message}. Retry apa:bootstrap_admin after correcting SES delivery.")
      :delivery_failed
    end

    def self.call(email:, delivery: InvitationDelivery)
      email = email.to_s.strip.downcase
      unless URI::MailTo::EMAIL_REGEXP.match?(email)
        raise ConfigurationError, 'Set APA_BOOTSTRAP_ADMIN_EMAIL to a valid email'
      end

      # Serialize bootstrap attempts, including first-run inserts, against each other.
      Invitation.transaction do
        Invitation.connection.execute('SELECT pg_advisory_xact_lock(86730124)')
        return :already_initialized if User.admin.exists?
        raise ConfigurationError, 'Bootstrap email already belongs to a user' if User.exists?(email_address: email)

        # Never leave a second outstanding admin invite after a configuration change.
        if Invitation.admin.where(accepted_at: nil).where.not(email_address: email).exists?
          raise ConfigurationError,
                'Another administrator invitation exists; resolve it before changing the bootstrap email'
        end

        invitation = Invitation.lock.find_or_initialize_by(email_address: email)
        raise ConfigurationError, 'Existing invitation cannot be promoted or re-used' if invitation.persisted? &&
                                                                                         (!invitation.admin? || invitation.accepted_at?)
        return :already_invited if invitation.delivered_at? && invitation.expires_at.future?

        token = SecureRandom.urlsafe_base64(32)
        invitation.update!(role: :admin, token_digest: Invitation.digest(token),
                           expires_at: 24.hours.from_now, delivered_at: nil)
        delivery.call(email: email, token: token)
        invitation.update!(delivered_at: Time.current)
        :invited
      end
    end
  end
end
