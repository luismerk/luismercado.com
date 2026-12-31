require 'test_helper'

class ApaInvitationsTest < ActionDispatch::IntegrationTest
  setup do
    host! ENV.fetch('APA_HOST', 'apa.localhost')
    @email = 'new-captain@example.test'
    Apa::BootstrapAdmin.call(email: @email, delivery: ->(email:, token:) { @token = token })
  end

  test 'opening the form does not consume an invitation' do
    get '/activate'
    assert_response :success
    assert_equal 'same-origin', response.headers['Referrer-Policy']
    assert_includes response.headers['Cache-Control'], 'no-store'
    assert_not Apa::User.exists?(email_address: @email)
    assert_nil Apa::Invitation.find_by!(email_address: @email).accepted_at
  end

  test 'password confirmation is required; valid token creates admin with server-side role' do
    post '/activate', params: { token: @token, password: 'long-password-123', password_confirmation: 'mismatch' }
    assert_response :unprocessable_entity
    assert_not Apa::User.exists?(email_address: @email)
    post '/activate',
         params: { token: @token, password: 'long-password-123', password_confirmation: 'long-password-123', role: 'member',
                   email_address: 'other@example.test' }
    assert_response :see_other
    assert Apa::User.find_by!(email_address: @email).admin?
    assert_not Apa::User.exists?(email_address: 'other@example.test')
    post '/activate',
         params: { token: @token, password: 'long-password-123', password_confirmation: 'long-password-123' }
    assert_response :unprocessable_entity
  end

  test 'activation form accepts a same-origin POST with real CSRF protection' do
    controller = Apa::InvitationsController
    previous_protection = controller.allow_forgery_protection
    previous_origin_check = controller.forgery_protection_origin_check
    controller.allow_forgery_protection = true
    controller.forgery_protection_origin_check = true

    https!
    get '/activate'
    assert_response :success
    assert_equal 'same-origin', response.headers['Referrer-Policy']
    csrf = Nokogiri::HTML(response.body).at_css('input[name="authenticity_token"]')['value']
    parameters = { token: @token, password: 'long-password-123',
                   password_confirmation: 'long-password-123', authenticity_token: csrf }

    # A null or cross-origin Origin must be rejected even with a valid token.
    ['null', 'https://untrusted.example'].each do |origin|
      post '/activate', params: parameters, headers: { 'Origin' => origin }
      assert_response :unprocessable_entity
      assert_not Apa::User.exists?(email_address: @email)
    end

    post '/activate', params: parameters.except(:authenticity_token),
                      headers: { 'Origin' => "https://#{ENV.fetch('APA_HOST', 'apa.localhost')}" }
    assert_response :unprocessable_entity
    assert_not Apa::User.exists?(email_address: @email)

    post '/activate', params: parameters, headers: { 'Origin' => "https://#{ENV.fetch('APA_HOST', 'apa.localhost')}" }
    assert_response :see_other
    assert Apa::User.find_by!(email_address: @email).admin?
  ensure
    controller.allow_forgery_protection = previous_protection
    controller.forgery_protection_origin_check = previous_origin_check
  end

  test 'no account is created without an invitation' do
    post '/activate',
         params: { token: 'invalid', password: 'long-password-123', password_confirmation: 'long-password-123' }
    assert_response :unprocessable_entity
    assert_not Apa::User.exists?(email_address: @email)
  end
end
