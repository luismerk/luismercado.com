module Apa
  # A separate, opt-in server-managed connection for a supported API credential.
  # The fixed query transport is shared with the experimental probe, but its
  # browser-token flags and credentials are not reused.
  class ConfiguredConnection < TemporaryConnection
    def self.allowed?(user)
      owner_email = ENV["APA_API_OWNER_EMAIL"].to_s.strip.downcase
      ENV["APA_API_ENABLED"] == "true" && owner_email.present? &&
        user&.admin? && user.email_address == owner_email
    end

    def self.roster_enabled?
      ENV["APA_API_ENABLED"] == "true" && ENV["APA_API_ROSTER_ENABLED"] == "true"
    end

    def teams_for(user)
      fetch_teams(token: credential_for(user))
    end

    def roster_for(user, team_id:)
      fetch_roster(token: credential_for(user), team_id: team_id).to_h.merge(source: "apa_configured")
    end

    # Only the account-bound entry points may use the configured credential.
    private :fetch_teams, :fetch_roster

    private

    def credential_for(user)
      raise Disabled, "Server-managed APA access is unavailable." unless self.class.allowed?(user)

      ENV.fetch("APA_API_AUTHORIZATION", "").presence ||
        raise(Disabled, "The APA API credential has not been configured.")
    end
  end
end
