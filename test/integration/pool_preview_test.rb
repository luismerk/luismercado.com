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
    assert_response :not_found
  ensure
    ENV["POOL_PREVIEW_ENABLED"] = previous
    ENV["POOL_HOST"] = previous_host
  end
end
