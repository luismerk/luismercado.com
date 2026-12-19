require "digest"
require "securerandom"

module Apa
  class LoginSession < ApplicationRecord
    TTL = 7.days
    belongs_to :user
    validates :token_digest, presence: true, uniqueness: true
    validates :expires_at, presence: true

    def self.issue!(user)
      token = SecureRandom.urlsafe_base64(32)
      login_session = create!(user: user, token_digest: digest(token), expires_at: TTL.from_now)
      [login_session, token]
    end

    def self.active_for(token)
      return if token.blank?

      includes(:user).where("expires_at > ?", Time.current).find_by(token_digest: digest(token))
    end

    def self.digest(token)
      Digest::SHA256.hexdigest(token)
    end
  end
end
