require "test_helper"

class ApaAttachRosterTest < ActionDispatch::IntegrationTest
  setup do
    @owner = Apa::User.create!(email_address: "attach-owner@example.test", password: "example-passphrase")
    @other = Apa::User.create!(email_address: "attach-other@example.test", password: "example-passphrase")
    @team = @owner.teams.create!(name: "Example Past Team")
    @history = @team.team_session_results.create!(year: 2024, season: "summer", session_points: 75)
    host! ENV.fetch("APA_HOST")
  end

  def login(user)
    post "/login", params: { email_address: user.email_address, password: "example-passphrase" },
      headers: { "REMOTE_ADDR" => "198.18.3.#{user.id % 250 + 1}" }
    assert_response :see_other
  end

  def payload(**changes)
    { confirmed: true, team_id: @team.id, roster: {
      team_name: @team.name, players: [{ name: "Example Player", skill_level: 3 }]
    } }.merge(changes)
  end

  test "explicitly attaches to a history-only team without replacing its identity or results" do
    login(@owner)
    assert_no_difference("Apa::Team.count") do
      assert_difference("Apa::TeamPlayer.count", 1) do
        post "/api/teams", params: payload, as: :json
      end
      assert_response :created
    end
    assert_equal @team.id, response.parsed_body["team"]["id"]
    assert_equal 75, @history.reload.session_points
    assert_equal @team.id, @history.team_id
    assert_equal "Example Player", @team.team_players.sole.name
    assert_no_difference("Apa::TeamPlayer.count") do
      post "/api/teams", params: payload, as: :json
    end
    assert_response :unprocessable_entity
  end

  test "does not implicitly match teams by name" do
    login(@owner)
    post "/api/teams", params: payload.except(:team_id), as: :json
    assert_response :unprocessable_entity
    assert_empty @team.team_players
  end

  test "validates exact team selection and authorization" do
    post "/api/teams", params: payload, as: :json
    assert_response :unauthorized
    login(@owner)
    [payload(team_id: "invalid"), payload(team_id: nil), payload(confirmed: false),
      payload(roster: payload[:roster].merge(team_name: "Different Team"))].each do |input|
      post "/api/teams", params: input, as: :json
      assert_response :unprocessable_entity
    end
    delete "/logout"
    login(@other)
    post "/api/teams", params: payload, as: :json
    assert_response :not_found
    assert_empty @team.team_players
  end
end
