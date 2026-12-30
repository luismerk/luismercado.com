require "base64"
require "json"
require "thread"

module Apa
  # Access credentials are held only in worker memory. Elastic Beanstalk injects
  # the refresh credential from an SSM SecureString environment secret.
  class ManagedAccessToken
    REFRESH_SKEW = 60
    UNKNOWN_EXPIRY_TTL = 15.minutes
    FAILURE_COOLDOWN = 60

    def self.allowed?(user)
      owner = ENV["APA_API_OWNER_EMAIL"].to_s.strip.downcase
      ENV["APA_REFRESH_ENABLED"] == "true" && owner.present? &&
        user&.admin? && user.email_address == owner && ENV["APA_REFRESH_TOKEN"].present?
    end

    def initialize(refresh_token: -> { ENV["APA_REFRESH_TOKEN"] }, clock: -> { Time.current })
      @refresh_token = refresh_token
      @clock = clock
      @mutex = Mutex.new
    end

    SHARED = new

    # A rejected token is replaced only if another thread hasn't already done
    # so. Hold the mutex across the bounded upstream refresh, not data queries.
    def authorization(client:, rejected: nil)
      @mutex.synchronize do
        now = @clock.call
        if @token && @refresh_at > now && (rejected.nil? || @token != rejected)
          return @token
        end
        if @retry_at && @retry_at > now
          raise @failure_type, "APA token renewal is temporarily unavailable. Try again later or use manual authorization."
        end

        refresh(client)
      end
    end

    def reject(token)
      @mutex.synchronize do
        return unless @token == token

        @token = nil
        @failure_type = TemporaryConnection::RejectedToken
        @retry_at = @clock.call + FAILURE_COOLDOWN
      end
    end

    # Do not include cached access credentials even in diagnostic inspection.
    def inspect
      "#<Apa::ManagedAccessToken [FILTERED]>"
    end

    private

    def refresh(client)
      secret = @refresh_token.call
      raise TemporaryConnection::Disabled, "APA refresh credential is not configured." if secret.blank?

      token = client.generate_access_token(refresh_token: secret)
      now = @clock.call
      expiry = jwt_expiry(token)
      if expiry && expiry <= now.to_i + REFRESH_SKEW
        raise TemporaryConnection::ExpiredToken, "APA returned an access token too close to expiration."
      end

      @refresh_at = expiry ? Time.at(expiry - REFRESH_SKEW) : now + UNKNOWN_EXPIRY_TTL
      @retry_at = nil
      @token = token
    rescue TemporaryConnection::Error => error
      @token = nil
      @failure_type = error.class
      @retry_at = @clock.call + FAILURE_COOLDOWN
      raise
    end

    # Unverified claims are used only as a refresh timing hint, never as proof
    # of identity or authorization. APA validates the actual credential.
    def jwt_expiry(token)
      parts = token.sub(/\ABearer +/i, "").split(".")
      return unless parts.length == 3

      payload = JSON.parse(Base64.urlsafe_decode64(parts[1]))
      expiry = payload.is_a?(Hash) && payload["exp"]
      expiry if expiry.is_a?(Integer) && expiry.between?(0, 253_402_300_799)
    rescue JSON::ParserError, ArgumentError
      nil
    end
  end
end
