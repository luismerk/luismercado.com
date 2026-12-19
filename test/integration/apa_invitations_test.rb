require "test_helper"

class ApaInvitationsTest < ActionDispatch::IntegrationTest
  setup do
    host! ENV.fetch("APA_HOST", "apa.localhost")
    @email = "new-captain@example.test"
    Apa::BootstrapAdmin.call(email: @email, delivery: ->(email:, token:) { @token = token })
  end

  test "opening the form does not consume an invitation" do
    get "/activate"
    assert_response :success
    assert_equal "no-referrer", response.headers["Referrer-Policy"]
    assert_includes response.headers["Cache-Control"], "no-store"
    assert_not Apa::User.exists?(email_address: @email)
    assert_nil Apa::Invitation.find_by!(email_address: @email).accepted_at
  end

  test "password confirmation is required; valid token creates admin with server-side role" do
    post "/activate", params: { token: @token, password: "long-password-123", password_confirmation: "mismatch" }
    assert_response :unprocessable_entity
    assert_not Apa::User.exists?(email_address: @email)
    post "/activate", params: { token: @token, password: "long-password-123", password_confirmation: "long-password-123", role: "member", email_address: "other@example.test" }
    assert_response :see_other
    assert Apa::User.find_by!(email_address: @email).admin?
    assert_not Apa::User.exists?(email_address: "other@example.test")
    post "/activate", params: { token: @token, password: "long-password-123", password_confirmation: "long-password-123" }
    assert_response :unprocessable_entity
  end

  test "no account is created without an invitation" do
    post "/activate", params: { token: "invalid", password: "long-password-123", password_confirmation: "long-password-123" }
    assert_response :unprocessable_entity
    assert_not Apa::User.exists?(email_address: @email)
  end
end
