require "test_helper"

class PoolPreviewTest < ActionDispatch::IntegrationTest
  test "preview host is opt in and does not expose practice APIs" do
    previous = ENV["POOL_PREVIEW_ENABLED"]
    previous_host = ENV["POOL_HOST"]
    ENV["POOL_PREVIEW_ENABLED"] = "true"
    ENV["POOL_HOST"] = "pool.localhost"
    host! "pool.localhost"
    get "/analytics"
    assert_redirected_to pool_login_path
    get "/login"
    assert_response :success
    assert_select "form"
    assert_includes response.headers["Cache-Control"], "no-store"
    get "/api/practice-matches"
    assert_response :unauthorized
  ensure
    ENV["POOL_PREVIEW_ENABLED"] = previous
    ENV["POOL_HOST"] = previous_host
  end
  test "existing accounts sign in independently and logout revokes pool access" do
    previous = ENV["POOL_PREVIEW_ENABLED"]
    previous_host = ENV["POOL_HOST"]
    ENV["POOL_PREVIEW_ENABLED"] = "true"
    ENV["POOL_HOST"] = "pool.localhost"
    user = Apa::User.create!(email_address: "pool-preview@example.test", password: "example-passphrase")
    credentials = { email_address: user.email_address, password: "example-passphrase" }
    host! "pool.localhost"
    post "/login", params: credentials.merge(password: "wrong")
    assert_response :unprocessable_entity
    post "/login", params: credentials
    assert_redirected_to pool_preview_path
    assert cookies[:pool_session].present?
    assert cookies[:apa_session].blank?
    get "/analytics"
    assert_response :success
    assert_select "#pool-root"
    get "/api/practice-matches"
    assert_response :success
    assert_equal [], response.parsed_body["matches"]
    host! ENV.fetch("APA_HOST")
    get "/practice"
    assert_redirected_to "/login"
    post "/login", params: credentials
    assert_response :redirect
    host! "pool.localhost"
    delete "/logout"
    assert_redirected_to pool_login_path
    get "/analytics"
    assert_redirected_to pool_login_path
    get "/api/practice-matches"
    assert_response :unauthorized
    host! ENV.fetch("APA_HOST")
    get "/practice"
    assert_response :success
  ensure
    ENV["POOL_PREVIEW_ENABLED"] = previous
    ENV["POOL_HOST"] = previous_host
  end
  test "pool API shares own matches but denies access to another account" do
    previous = ENV["POOL_PREVIEW_ENABLED"]
    previous_host = ENV["POOL_HOST"]
    ENV["POOL_PREVIEW_ENABLED"] = "true"
    ENV["POOL_HOST"] = "pool.localhost"
    user = Apa::User.create!(email_address: "pool-api@example.test", password: "example-passphrase")
    other = Apa::User.create!(email_address: "pool-other@example.test", password: "example-passphrase")
    metadata = { opponent_name: "Example opponent", played_on: "2026-12-19", player_race_to: nil, opponent_race_to: nil }
    foreign_match = other.practice_matches.create!(metadata)
    host! "pool.localhost"
    post "/login", params: { email_address: user.email_address, password: "example-passphrase" }, headers: { "REMOTE_ADDR" => "198.18.10.1" }
    assert_response :see_other
    get "/api/practice-matches"
    assert_response :success
    assert_empty response.parsed_body["matches"]
    patch "/api/practice-matches/#{foreign_match.id}", params: { action: "delete", revision: 0 }, as: :json
    assert_response :not_found
    assert Apa::PracticeMatch.exists?(foreign_match.id)
    post "/api/practice-matches", params: metadata, as: :json
    assert_response :created
    match = response.parsed_body.fetch("match")
    assert_equal user.id, Apa::PracticeMatch.find(match["id"]).user_id
    host! ENV.fetch("APA_HOST")
    post "/login", params: { email_address: user.email_address, password: "example-passphrase" }, headers: { "REMOTE_ADDR" => "198.18.10.2" }
    assert_response :see_other
    get "/api/practice-matches"
    assert_response :success
    assert_equal [match["id"]], response.parsed_body["matches"].map { |item| item["id"] }
  ensure
    ENV["POOL_PREVIEW_ENABLED"] = previous
    ENV["POOL_HOST"] = previous_host
  end
end
