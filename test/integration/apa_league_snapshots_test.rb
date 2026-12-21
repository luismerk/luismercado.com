require "test_helper"
require "minitest/mock"

class ApaLeagueSnapshotsTest < ActionDispatch::IntegrationTest
  setup do
    @admin = Apa::User.create!(email_address: "sync-admin@example.test", password: "example-passphrase", role: :admin)
    @member = Apa::User.create!(email_address: "sync-member@example.test", password: "example-passphrase")
    @previous_env = %w[APA_MANUAL_SYNC_ENABLED APA_TEMPORARY_CONNECTION_ENABLED APA_TEMPORARY_ROSTER_ENABLED].to_h { |key| [key, ENV[key]] }
    @previous_env.each_key { |key| ENV[key] = "true" }
    @requests = []
    @token = "synthetic-token"
    @teams = [{ id: 12, name: "Example Team", division: { type: "EIGHT" } },
      { id: 13, name: "Another Team", division: { type: "EIGHT" } },
      { id: 99, name: "Nine Ball", division: { type: "NINE" } }]
    @service = Apa::TemporaryConnection.new(transport: ->(request) {
      assert_equal @token, request["Authorization"]
      operation = JSON.parse(request.body).sole
      @requests << operation["operationName"]
      if operation["operationName"] == "CaptainOwnTeams"
        [200, JSON.generate(data: { viewer: { __typename: "Member", teams: @teams } })]
      elsif operation["operationName"] == "CaptainOwnTeamRoster"
        id = operation.fetch("variables").fetch("id")
        team = @teams.find { |entry| entry[:id] == id }
        assert_equal "EIGHT", team.fetch(:division).fetch(:type)
        [200, JSON.generate(data: { team: team.merge(roster: [{ displayName: "Example Player", skillLevel: 4 }]) })]
      else
        flunk "Unexpected provider operation"
      end
    })
    host! ENV.fetch("APA_HOST")
  end

  teardown do
    @previous_env.each { |key, value| ENV[key] = value }
  end

  def sign_in(user)
    post "/login", params: { email_address: user.email_address, password: "example-passphrase" },
      headers: { "REMOTE_ADDR" => "192.0.2.#{user.id % 250 + 1}" }
    assert_response :see_other
  end

  def sync(service = @service, parameters = { confirmed: true, temporary_token: @token })
    Apa::TemporaryConnection.stub(:new, service) do
      post "/api/league-snapshot", params: parameters, as: :json
    end
  end

  test "explicit sync saves only own 8-ball rosters and reads without contacting APA" do
    sign_in(@admin)
    get "/api/league-snapshot"
    assert_response :success
    assert_empty response.parsed_body.fetch("teams")
    assert_empty @requests

    sync
    assert_response :success
    assert_equal %w[CaptainOwnTeams CaptainOwnTeamRoster CaptainOwnTeamRoster], @requests
    assert_equal %w[12 13], response.parsed_body.fetch("teams").map { |team| team.fetch("external_id") }
    assert_not_includes response.body, @token
    assert_not_includes response.headers["Set-Cookie"].to_s, @token
    assert_equal 1, Apa::LeagueSnapshot.where(owner: @admin).count
    assert_equal ["name", "skill_level"], @admin.reload.league_snapshot.teams.first.fetch("players").first.keys.sort
    assert_not_includes @admin.league_snapshot.teams.to_json, @token

    @requests.clear
    get "/api/league-snapshot"
    assert_response :success
    assert_empty @requests
    assert_includes response.headers["Cache-Control"], "no-store"
    assert_equal 2, response.parsed_body.fetch("teams").length

    delete "/logout"
    sign_in(@admin)
    get "/api/league-snapshot"
    assert_response :success
    assert_equal 2, response.parsed_body.fetch("teams").length
    assert_empty @requests
  end

  test "repeat sync upserts by external id and retains previously observed teams with labels" do
    sign_in(@admin)
    sync
    assert_response :success
    travel 1.minute do
      @teams.reject! { |team| team[:id] == 13 }
      @teams.first[:name] = "Renamed Team"
      sync
      assert_response :success
      teams = response.parsed_body.fetch("teams")
      assert_equal 2, teams.length
      assert_equal "Renamed Team", teams.find { |team| team["external_id"] == "12" }["name"]
      assert_equal false, teams.find { |team| team["external_id"] == "13" }["in_latest_sync"]
      assert_equal 1, Apa::LeagueSnapshot.where(owner: @admin).count
    end
  end

  test "failed roster sync leaves previous complete snapshot untouched" do
    sign_in(@admin)
    sync
    assert_response :success
    previous = @admin.reload.league_snapshot.attributes
    failed = Apa::TemporaryConnection.new(transport: ->(request) {
      operation = JSON.parse(request.body).sole["operationName"]
      if operation == "CaptainOwnTeams"
        [200, JSON.generate(data: { viewer: { __typename: "Member", teams: @teams } })]
      else
        [429, "private error"]
      end
    })
    sync(failed)
    assert_response :too_many_requests
    assert_equal previous, @admin.league_snapshot.reload.attributes
    assert_not_includes response.body, "private error"
  end

  test "authorization, opt-in, and fresh explicit token are required" do
    get "/api/league-snapshot"
    assert_response :unauthorized
    sign_in(@member)
    sync
    assert_response :forbidden
    sign_in(@admin)
    sync(@service, { confirmed: true })
    assert_response :unprocessable_entity
    ENV["APA_MANUAL_SYNC_ENABLED"] = "false"
    sync
    assert_response :service_unavailable
    assert_empty @requests
    assert_equal 0, Apa::LeagueSnapshot.where(owner: @admin).count
  end

  test "snapshot is isolated by dashboard owner and legacy live endpoints are disabled while syncing" do
    sign_in(@admin)
    sync
    assert_response :success
    post "/api/temporary-connection", params: { confirmed: true, temporary_token: @token }, as: :json
    assert_response :not_found
    post "/api/connected-teams", params: {}, as: :json
    assert_response :not_found
    delete "/logout"
    sign_in(@member)
    get "/api/league-snapshot"
    assert_response :success
    assert_empty response.parsed_body.fetch("teams")
    assert_equal false, response.parsed_body["sync_available"]
    host! "luismercado.com"
    get "/api/league-snapshot"
    assert_response :not_found
  end
end
