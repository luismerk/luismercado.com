require "timeout"

module Apa
  class ManualLeagueSync
    class Superseded < StandardError; end

    def self.enabled?
      ENV["APA_MANUAL_SYNC_ENABLED"] == "true" && TemporaryConnection.roster_enabled?
    end

    def initialize(owner:, connection: TemporaryConnection.new)
      @owner = owner
      @connection = connection
    end

    def call(token:)
      raise TemporaryConnection::Disabled, "Manual APA sync is disabled." unless self.class.enabled? && @owner.admin?
      started_at = Time.current
      # All upstream work precedes the database transaction. A timeout or any
      # failed roster request leaves the previous published snapshot unchanged.
      teams = Timeout.timeout(40, TemporaryConnection::Unavailable, "APA sync took too long. Try again later.") do
        @connection.fetch_own_8_ball_rosters(token: token)
      end
      if teams.any? { |team| team.fetch(:players).any? { |player| player.fetch(:name) == "Name unavailable" } }
        raise TemporaryConnection::UnexpectedResponse, "APA returned incomplete player names. Previous data was kept."
      end

      @owner.with_lock do
        snapshot = LeagueSnapshot.find_or_initialize_by(owner: @owner)
        raise Superseded, "A newer sync has already completed. Reload your teams." if snapshot.synced_at && snapshot.synced_at > started_at
        synced_at = Time.current
        previous = snapshot.teams.index_by { |team| team.fetch("external_id") }
        previous.transform_values! { |team| team.merge("in_latest_sync" => false) }
        teams.each do |team|
          previous[team.fetch(:external_id)] = team.deep_stringify_keys.merge(
            "last_seen_at" => synced_at.iso8601, "in_latest_sync" => true
          )
        end
        snapshot.update!(teams: previous.values, synced_at: synced_at)
        snapshot
      end
    end
  end
end
