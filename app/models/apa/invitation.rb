require 'digest'
require 'securerandom'
require 'uri'

module Apa
  class Invitation < ApplicationRecord
    class InvalidInvitation < StandardError; end

    normalizes :email_address, with: ->(email) { email.strip.downcase }
    enum :role, { member: 'member', captain: 'captain', admin: 'admin', practice_only: 'practice_only' }, validate: true
    validates :email_address, presence: true, format: { with: URI::MailTo::EMAIL_REGEXP }
    validates :token_digest, :expires_at, presence: true

    def self.digest(token)
      Digest::SHA256.hexdigest(token)
    end

    def self.redeem!(token:, password:, password_confirmation:, required_role: nil)
      raise InvalidInvitation unless token.match?(/\A[A-Za-z0-9_-]{43}\z/)

      digest_value = digest(token)
      invitation = find_by(token_digest: digest_value)
      raise InvalidInvitation unless invitation

      invitation.with_lock do
        raise InvalidInvitation unless invitation.token_digest == digest_value &&
                                       invitation.delivered_at? && !invitation.accepted_at? && invitation.expires_at.future?
        raise InvalidInvitation if required_role && invitation.role != required_role.to_s
        raise InvalidInvitation if User.exists?(email_address: invitation.email_address)

        user = User.create!(email_address: invitation.email_address, role: invitation.role,
                            password: password, password_confirmation: password_confirmation)
        invitation.update!(accepted_at: Time.current)
        user
      end
    rescue ActiveRecord::RecordNotUnique
      raise InvalidInvitation
    end
  end
end
