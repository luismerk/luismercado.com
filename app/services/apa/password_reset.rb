require 'digest'

module Apa
  class PasswordReset
    class InvalidToken < StandardError; end

    PURPOSE = :password_reset

    def self.issue(user)
      locator = user.signed_id(purpose: PURPOSE, expires_in: 30.minutes)
      proof = user.signed_id(purpose: purpose(user), expires_in: 30.minutes)
      "#{locator}~#{proof}"
    end

    def self.redeem!(token:, password:, password_confirmation:, pool: false)
      locator, proof = token.split('~', 2)
      raise InvalidToken if locator.blank? || proof.blank? || token.bytesize > 4096

      user = User.find_signed(locator, purpose: PURPOSE)
      raise InvalidToken unless user

      user.with_lock do
        verified = User.find_signed(proof, purpose: purpose(user))
        raise InvalidToken unless verified == user && (!pool || user.practice_only?)

        if password.blank? || password.bytesize > 72 || password != password_confirmation
          user.errors.add(:password, 'must be present, at most 72 bytes, and match confirmation')
          raise ActiveRecord::RecordInvalid, user
        end

        user.update!(password: password, password_confirmation: password_confirmation)
      end
      user
    end

    def self.purpose(user)
      "#{PURPOSE}:#{Digest::SHA256.hexdigest(user.password_digest)}"
    end
    private_class_method :purpose
  end
end
