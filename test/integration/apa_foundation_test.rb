require "test_helper"

class ApaFoundationTest < ActionDispatch::IntegrationTest
  setup do
    @user = Apa::User.create!(email_address: "captain@example.test", password: "example-passphrase")
    host! ENV.fetch("APA_HOST")
  end

  test "private dashboard and deep links redirect to login" do
    get "/"
    assert_redirected_to "/login"
    assert_includes response.headers["Cache-Control"], "no-store"
    get "/team"
    assert_redirected_to "/login"
    get "/api/me"
    assert_response :unauthorized
    assert_equal "Authentication required", response.parsed_body["error"]
  end

  test "invalid credentials cannot establish a session" do
    post "/login", params: { email_address: @user.email_address, password: "bad" }
    assert_response :unprocessable_entity
    assert_select "[role=alert]", "Invalid email or password."
    assert_equal 0, Apa::LoginSession.count
  end

  test "sign in, private API, dashboard and sign out" do
    assert_difference "Apa::LoginSession.count", 1 do
      post "/login", params: { email_address: @user.email_address.upcase, password: "example-passphrase" }
      assert_response :see_other
    end
    get "/"
    assert_response :success
    assert_select "#apa-root"
    assert_includes response.headers["Cache-Control"], "no-store"
    get "/matches"
    assert_response :success
    get "/api/me"
    assert_equal @user.email_address, response.parsed_body["email_address"]
    assert_difference "Apa::LoginSession.count", -1 do
      delete "/logout"
      assert_response :see_other
    end
    get "/api/me"
    assert_response :unauthorized
  end

  test "public routes remain public and separate from APA" do
    host! "luismercado.com"
    get "/"
    assert_response :success
    assert_select "#root"
    get "/physics"
    assert_response :success
    assert_select "#root"
    get "/login"
    assert_response :success
    assert_select "#root"
    get "/api/me"
    assert_response :not_found
    post "/login"
    assert_response :not_found
  end

  test "unknown APA API and asset paths are not SPA fallbacks" do
    get "/api/unknown"
    assert_response :not_found
    get "/vite/missing.js"
    assert_response :not_found
  end
end
