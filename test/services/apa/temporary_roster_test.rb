require "test_helper"

class ApaTemporaryRosterTest < ActiveSupport::TestCase
  setup do
    @old_connection = ENV["APA_TEMPORARY_CONNECTION_ENABLED"]
    @old_roster = ENV["APA_TEMPORARY_ROSTER_ENABLED"]
    ENV["APA_TEMPORARY_CONNECTION_ENABLED"] = "true"
    ENV["APA_TEMPORARY_ROSTER_ENABLED"] = "true"
    @calls = []
  end

  teardown do
    ENV["APA_TEMPORARY_CONNECTION_ENABLED"] = @old_connection
    ENV["APA_TEMPORARY_ROSTER_ENABLED"] = @old_roster
  end

  def team(id = 12, format = "EIGHT")
    { id: id, name: "Example Team", division: { type: format } }
  end

  def viewer(teams = [team, team(99, "NINE")])
    JSON.generate([{ data: { viewer: { __typename: "Member", teams: teams } } }])
  end

  def roster(overrides = {})
    JSON.generate([{ data: { team: team.merge(roster: [
      { displayName: "Player A", skillLevel: 3, memberNumber: "private-member", extra: "private-extra" },
      { displayName: "Player B", skillLevel: nil }
    ]).merge(overrides) } }])
  end

  def service(*responses)
    Apa::TemporaryConnection.new(transport: ->(request) {
      assert_equal "synthetic-token", request["Authorization"]
      assert_nil request["Origin"]
      assert_nil request["Referer"]
      @calls << JSON.parse(request.body).sole
      flunk "Unexpected outbound call" if responses.empty?
      responses.shift
    })
  end

  test "feature is disabled by default and disabling team lookup also disables roster" do
    ENV.delete("APA_TEMPORARY_ROSTER_ENABLED")
    assert_not Apa::TemporaryConnection.roster_enabled?
    assert_raises(Apa::TemporaryConnection::Disabled) { service.fetch_roster(token: "synthetic-token", team_id: "12") }
    ENV["APA_TEMPORARY_ROSTER_ENABLED"] = "true"
    ENV["APA_TEMPORARY_CONNECTION_ENABLED"] = "false"
    assert_raises(Apa::TemporaryConnection::Disabled) { service.fetch_roster(token: "synthetic-token", team_id: "12") }
    assert_empty @calls
  end

  test "checks membership before a fixed roster request and projects only name and skill level" do
    snapshot = service([200, viewer], [200, roster]).fetch_roster(token: "synthetic-token", team_id: "12").to_h
    assert_equal({ source: "apa_temporary", format: "8-ball", team_name: "Example Team",
      players: [{ name: "Player A", skill_level: 3 }, { name: "Player B", skill_level: nil }] }, snapshot)
    assert_equal %w[CaptainOwnTeams CaptainOwnTeamRoster], @calls.map { |call| call["operationName"] }
    assert_equal Apa::TemporaryConnection::QUERY, @calls.first["query"]
    assert_not @calls.first.key?("variables")
    assert_equal Apa::TemporaryConnection::ROSTER_QUERY, @calls.last["query"]
    assert_equal({ "id" => 12 }, @calls.last["variables"])
    assert_not_includes @calls.last["query"], "memberNumber"
    assert_not_includes @calls.last["query"], "matches"
    assert_not_includes snapshot.to_json, "private"
  end

  test "invalid IDs cause no upstream request" do
    [nil, "", "-1", "0", "012", "2147483648", "12) { id", 12].each do |id|
      assert_raises(Apa::TemporaryConnection::ForbiddenTeam) { service.fetch_roster(token: "synthetic-token", team_id: id) }
    end
    assert_empty @calls
  end

  test "unowned or non-8-ball teams never trigger a roster query" do
    ["13", "99"].each do |id|
      @calls.clear
      assert_raises(Apa::TemporaryConnection::ForbiddenTeam) do
        service([200, viewer]).fetch_roster(token: "synthetic-token", team_id: id)
      end
      assert_equal ["CaptainOwnTeams"], @calls.map { |call| call["operationName"] }
    end
  end

  test "rejected viewer lookup does not retry or fetch roster" do
    assert_raises(Apa::TemporaryConnection::RejectedToken) do
      service([403, "private-error"]).fetch_roster(token: "synthetic-token", team_id: "12")
    end
    assert_equal 1, @calls.size
  end

  test "rejects mismatched team, unsupported format and bad roster without leaking fields" do
    [{ id: 13 }, { division: { type: "NINE" } }, { roster: [] },
      { roster: [{ displayName: "private-name", skillLevel: 8 }] },
      { roster: [{ displayName: "private-name" }] }].each do |change|
      @calls.clear
      error = assert_raises(Apa::TemporaryConnection::UnexpectedResponse) do
        service([200, viewer], [200, roster(change)]).fetch_roster(token: "synthetic-token", team_id: "12")
      end
      assert_not_includes error.message, "private-name"
      assert_equal 2, @calls.size
    end
  end
end
