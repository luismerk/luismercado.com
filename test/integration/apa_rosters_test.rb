require "test_helper"

class ApaRosterPreviewTest < ActionDispatch::IntegrationTest
  setup do
    @user = Apa::User.create!(email_address: "roster@example.test", password: "example-passphrase")
    host! ENV.fetch("APA_HOST")
    @parameters = { roster: { team_name: "Example Team", players: [{ name: "Player A", skill_level: 3 }] } }
  end

  def sign_in
    post "/login", params: { email_address: @user.email_address, password: "example-passphrase" }
    assert_response :see_other
  end

  test "private roster preview requires authentication" do
    post "/api/roster/preview", params: @parameters, as: :json
    assert_response :unauthorized
    assert_includes response.headers["Cache-Control"], "no-store"
  end

  test "authenticated JSON preview returns normalized data with no persistence" do
    sign_in
    post "/api/roster/preview", params: @parameters, as: :json
    assert_response :success
    assert_equal false, response.parsed_body["saved"]
    roster = response.parsed_body["roster"]
    assert_equal "manual", roster["source"]
    assert_equal "Example Team", roster["team_name"]
    assert_equal [{ "name" => "Player A", "skill_level" => 3 }], roster["players"]
    assert_includes response.headers["Cache-Control"], "no-store"
    delete "/logout"
    post "/api/roster/preview", params: @parameters, as: :json
    assert_response :unauthorized
  end

  test "invalid or non-JSON payload is rejected" do
    sign_in
    post "/api/roster/preview", params: { roster: { team_name: "Test", players: [] } }, as: :json
    assert_response :unprocessable_entity
    assert response.parsed_body["error"]
    post "/api/roster/preview", params: @parameters
    assert_response :unsupported_media_type
  end

  test "public host and GET cannot access the preview endpoint" do
    sign_in
    get "/api/roster/preview"
    assert_response :not_found
    host! "luismercado.com"
    post "/api/roster/preview", params: @parameters, as: :json
    assert_response :not_found
  end

  test "request logging filters entire roster payload" do
    filter = ActiveSupport::ParameterFilter.new(Rails.application.config.filter_parameters)
    assert_equal "[FILTERED]", filter.filter(@parameters)[:roster]
  end

  test "preview preserves real CSRF and origin checks" do
    https!
    sign_in
    controller = Apa::RostersController
    dashboard = Apa::DashboardController
    previous_dashboard_protection = dashboard.allow_forgery_protection
    dashboard.allow_forgery_protection = true
    previous_protection = controller.allow_forgery_protection
    previous_origin_check = controller.forgery_protection_origin_check
    controller.allow_forgery_protection = true
    controller.forgery_protection_origin_check = true

    get "/team"
    assert_response :success
    token = Nokogiri::HTML(response.body).at_css('meta[name="csrf-token"]')
    assert token, "Dashboard should render a CSRF token when protection is enabled"
    csrf = token["content"]
    origin = "https://#{ENV.fetch("APA_HOST")}"
    post "/api/roster/preview", params: @parameters, as: :json, headers: { "Origin" => origin }
    assert_response :unprocessable_entity
    post "/api/roster/preview", params: @parameters, as: :json,
      headers: { "Origin" => "https://untrusted.example", "X-CSRF-Token" => csrf }
    assert_response :unprocessable_entity
    post "/api/roster/preview", params: @parameters, as: :json,
      headers: { "Origin" => origin, "X-CSRF-Token" => csrf }
    assert_response :success
  ensure
    dashboard.allow_forgery_protection = previous_dashboard_protection if dashboard
    if controller
      controller.allow_forgery_protection = previous_protection
      controller.forgery_protection_origin_check = previous_origin_check
    end
  end
end
