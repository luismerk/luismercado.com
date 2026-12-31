require 'test_helper'

module Apa
  class ProspectiveForecastCollectionTest < ActiveSupport::TestCase
    test 'collects only upcoming current-team matches when explicitly enabled' do
      travel_to Time.utc(2026, 12, 31, 12) do
        owner = User.create!(email_address: 'collection@example.test', password: 'synthetic-passphrase',
                             role: 'captain', practice_display_name: 'Captain')
        matches = [-1, 12, 25].map.with_index do |hours, index|
          { external_id: (301 + index).to_s, starts_at: (Time.current + hours.hours).iso8601 }
        end
        owner.create_league_snapshot!(synced_at: Time.current, teams: [
                                        { external_id: '101', in_latest_sync: true, schedule: { matches: matches } }.deep_stringify_keys
                                      ])
        calls = []
        capture = Object.new
        capture.define_singleton_method(:call) do |**args|
          calls << args
          nil
        end
        service = ProspectiveForecastCollection.new(owner: owner, capture: capture)
        previous = ENV.fetch('APA_FORECAST_COLLECTION_ENABLED', nil)
        begin
          ENV.delete('APA_FORECAST_COLLECTION_ENABLED')
          assert_empty service.call
          assert_empty calls
          ENV['APA_FORECAST_COLLECTION_ENABLED'] = 'true'
          assert_equal ['insufficient_evidence'], service.call.pluck(:status)
          assert_equal [{ team_external_id: '101', match_external_id: '302',
                          strategy: 'points', allow_conditional: false }], calls
        ensure
          ENV['APA_FORECAST_COLLECTION_ENABLED'] = previous
        end
      end
    end
  end
end
