require "test_helper"

class Apa::WeeklyScoreConnectionTest < ActiveSupport::TestCase
  test "requests unique roster IDs and isolates missing data" do
    requested = []
    connection = Apa::TemporaryConnection.new(transport: ->(request) {
      operation = JSON.parse(request.body).first
      id = operation.fetch("variables").fetch("id")
      requested << id
      [200, JSON.generate({ data: id == 1 ? { player: { id: 1, scores: [] } } : nil })]
    })
    result = connection.fetch_weekly_scores(token: "test-token", rosters: [
      { players: [{ external_id: "1" }, { external_id: "2" }, { external_id: "1" }, { external_id: "invalid" }] }
    ])
    assert_equal [1, 2], requested
    assert_equal({ scores: [], status: "complete" }, result.fetch("1"))
    assert_equal "unsupported_response", result.fetch("2").fetch(:status)
  end
end
