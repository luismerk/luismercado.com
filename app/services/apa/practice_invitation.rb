require 'securerandom'
require 'uri'

module Apa
  class PracticeInvitation
    class InvalidInvitation < StandardError; end

    def self.call(email:, delivery: InvitationDelivery)
      email = email.to_s.strip.downcase
      unless email.bytesize <= 254 && URI::MailTo::EMAIL_REGEXP.match?(email)
        raise InvalidInvitation, 'Enter a valid email address.'
      end

      Invitation.transaction do
        # Coordinate invitation issuance with the existing administrator bootstrap.
        Invitation.connection.execute('SELECT pg_advisory_xact_lock(86730124)')
        raise InvalidInvitation, 'An account already exists for this email.' if User.exists?(email_address: email)

        invitation = Invitation.lock.find_or_initialize_by(email_address: email)
        if invitation.persisted? && (!invitation.practice_only? || invitation.accepted_at?)
          raise InvalidInvitation, 'An existing invitation cannot be replaced.'
        end
        return :already_invited if invitation.delivered_at? && invitation.expires_at.future?

        token = SecureRandom.urlsafe_base64(32)
        invitation.update!(role: :practice_only, token_digest: Invitation.digest(token),
                           expires_at: 24.hours.from_now, delivered_at: nil)
        delivery.call(email: email, token: token, role: :practice_only)
        invitation.update!(delivered_at: Time.current)
        :invited
      end
    end
  end
end
