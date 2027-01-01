require 'digest'

module Apa
  class PasswordResetLimit < ApplicationRecord
    def self.allow?(scope:, identity:, limit:, window:)
      now = Time.current
      seconds = window.to_i
      boundary = Time.at((now.to_i / seconds + 1) * seconds).utc
      bucket = Digest::SHA256.hexdigest([scope, identity, boundary.to_i].join(':'))
      counter = create_or_find_by!(bucket: bucket) { |row| row.expires_at = boundary }
      allowed = counter.with_lock do
        next false if counter.attempts >= limit

        counter.update!(attempts: counter.attempts + 1)
        true
      end
      where(expires_at: ...now).delete_all if rand(100).zero?
      allowed
    end
  end
end
