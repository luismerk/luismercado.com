require 'uri'

module Apa
  class User < ApplicationRecord
    enum :role, { member: 'member', captain: 'captain', admin: 'admin', practice_only: 'practice_only' }, validate: true
    has_secure_password
    has_many :login_sessions, dependent: :destroy
    has_many :league_sync_observations, foreign_key: :owner_id, inverse_of: :owner, dependent: :destroy
    has_one :league_snapshot, foreign_key: :owner_id, inverse_of: :owner, dependent: :destroy
    has_many :teams, foreign_key: :owner_id, inverse_of: :owner, dependent: :destroy

    has_many :match_plans, foreign_key: :owner_id, inverse_of: :owner, dependent: :destroy
    has_many :prediction_snapshots, foreign_key: :owner_id, inverse_of: :owner, dependent: :restrict_with_exception
    has_many :practice_matches, dependent: :destroy

    normalizes :practice_display_name, with: ->(name) { name.strip }
    validates :practice_display_name, presence: true, length: { maximum: 80 }, format: { without: /[[:cntrl:]]/ }

    normalizes :email_address, with: ->(email) { email.strip.downcase }
    validates :email_address, presence: true, uniqueness: true, format: { with: URI::MailTo::EMAIL_REGEXP }
    validates :password, length: { minimum: 12 }, if: -> { password.present? }

    # Password changes revoke existing sessions.
    after_update :revoke_sessions, if: :saved_change_to_password_digest?

    def captain_tools?
      captain? || admin?
    end

    private

    def revoke_sessions
      login_sessions.delete_all
    end
  end
end
