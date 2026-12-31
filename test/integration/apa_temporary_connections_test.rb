require 'test_helper'
require 'minitest/mock'

class ApaTemporaryConnectionsTest < ActionDispatch::IntegrationTest
  setup do
    @admin = Apa::User.create!(email_address: 'probe-admin@example.test', password: 'example-passphrase', role: :admin)
    @member = Apa::User.create!(email_address: 'probe-member@example.test', password: 'example-passphrase')
    @parameters = { temporary_token: 'synthetic-test-token', confirmed: true }
    @service = Apa::TemporaryConnection.new(transport: lambda { |request|
      assert_equal @parameters[:temporary_token], request['Authorization']
      [200, JSON.generate(data: { viewer: { __typename: 'Member', teams: [
                            { id: 12, name: 'Example Team', division: { type: 'EIGHT' } }
                          ] } })]
    })
    @old_enabled = ENV.fetch('APA_TEMPORARY_CONNECTION_ENABLED', nil)
    ENV['APA_TEMPORARY_CONNECTION_ENABLED'] = 'true'
    host! ENV.fetch('APA_HOST')
  end

  teardown do
    ENV['APA_TEMPORARY_CONNECTION_ENABLED'] = @old_enabled
  end

  def sign_in(user)
    post '/login', params: { email_address: user.email_address, password: 'example-passphrase' },
                   headers: { 'REMOTE_ADDR' => "198.51.100.#{(user.id % 250) + 1}" }
    assert_response :see_other
  end

  def request_connection(parameters = @parameters, headers: {})
    # Never use a live network request in this suite.
    Apa::TemporaryConnection.stub(:new, @service) do
      post '/api/temporary-connection', params: parameters, as: :json, headers: headers
    end
  end

  test 'unauthenticated and non-admin accounts cannot use the connector' do
    request_connection
    assert_response :unauthorized
    assert_includes response.headers['Cache-Control'], 'no-store'
    sign_in(@member)
    get '/team'
    assert_select '#apa-root[data-temporary-connection="false"]'
    request_connection
    assert_response :forbidden
  end

  test 'admin receives only transient own-team data' do
    sign_in(@admin)
    get '/team'
    assert_select '#apa-root[data-temporary-connection="true"]'
    request_connection
    assert_response :success
    assert_equal({
                   'source' => 'apa_temporary', 'saved' => false, 'remembered' => true,
                   'teams' => [{ 'external_id' => '12', 'name' => 'Example Team', 'format' => 'EIGHT' }]
                 }, response.parsed_body)
    assert_includes response.headers['Cache-Control'], 'no-store'
    assert_not_includes response.body, @parameters[:temporary_token]
  end

  test 'successful test survives a dashboard reload and reuses the submitted authorization' do
    sign_in(@admin)
    request_connection
    assert_response :success
    assert_equal true, response.parsed_body['remembered']
    assert_includes response.headers['Set-Cookie'].to_s.downcase, 'httponly'
    assert_not_includes response.headers['Set-Cookie'].to_s, @parameters[:temporary_token]

    get '/team'
    assert_select '#apa-root[data-temporary-authorization-mode="temporary"]'
    assert_not_includes response.body, @parameters[:temporary_token]
    request_connection({ confirmed: true })
    assert_response :success
    assert_equal true, response.parsed_body['remembered']

    post '/api/temporary-connection/disconnect', params: {}, as: :json
    assert_response :success
    get '/team'
    assert_select '#apa-root[data-temporary-authorization-mode="configured"]'
    request_connection({ confirmed: true })
    assert_response :unprocessable_entity
    assert_equal 'credential_missing', response.parsed_body['code']
  end

  test 'signing out and back in clears the remembered authorization' do
    sign_in(@admin)
    request_connection
    assert_response :success
    delete '/logout'
    assert_response :see_other
    sign_in(@admin)
    get '/team'
    assert_select '#apa-root[data-temporary-authorization-mode="configured"]'
  end

  test 'disabled connector is unavailable and hidden' do
    ENV['APA_TEMPORARY_CONNECTION_ENABLED'] = 'false'
    sign_in(@admin)
    get '/team'
    assert_select '#apa-root[data-temporary-connection="false"]'
    request_connection
    assert_response :not_found
  end

  test 'rejects unconfirmed or extra inputs and URL credentials' do
    sign_in(@admin)
    request_connection(@parameters.merge(confirmed: false))
    assert_response :unprocessable_entity
    request_connection(@parameters.merge(query: 'mutation'))
    assert_response :unprocessable_entity
    Apa::TemporaryConnection.stub(:new, @service) do
      post '/api/temporary-connection?extra=1', params: @parameters, as: :json
    end
    assert_response :unprocessable_entity
  end

  test 'credential expiry is explicitly identified without exposing provider details' do
    sign_in(@admin)
    request_connection
    assert_response :success
    expired = Apa::TemporaryConnection.new(transport: lambda { |*|
      [200,
       JSON.generate(errors: [{ message: 'private provider detail', extensions: { code: 'TOKEN_EXPIRED' } }],
                     data: nil)]
    })
    Apa::TemporaryConnection.stub(:new, expired) do
      post '/api/temporary-connection', params: { confirmed: true }, as: :json
    end
    assert_response :unprocessable_entity
    assert_equal 'credential_expired', response.parsed_body['code']
    assert_not_includes response.body, @parameters[:temporary_token]
    assert_not_includes response.body, 'private provider detail'
    get '/team'
    assert_select '#apa-root[data-temporary-authorization-mode="replacement_required"]'
  end

  test 'explicit team-list requests have no separate controller cooldown' do
    sign_in(@admin)
    5.times do
      request_connection
      assert_response :success
    end
  end

  test 'public host and GET do not expose the connector' do
    sign_in(@admin)
    get '/api/temporary-connection'
    assert_response :not_found
    host! 'luismercado.com'
    request_connection
    assert_response :not_found
  end

  test 'temporary token is filtered from parameter logs' do
    filter = ActiveSupport::ParameterFilter.new(Rails.application.config.filter_parameters)
    assert_equal '[FILTERED]', filter.filter(@parameters)[:temporary_token]
  end

  test 'requires actual dashboard CSRF token and same origin' do
    https!
    sign_in(@admin)
    controller = Apa::TemporaryConnectionsController
    dashboard = Apa::DashboardController
    previous_dashboard = dashboard.allow_forgery_protection
    previous_protection = controller.allow_forgery_protection
    previous_origin = controller.forgery_protection_origin_check
    dashboard.allow_forgery_protection = true
    controller.allow_forgery_protection = true
    controller.forgery_protection_origin_check = true

    get '/team'
    assert_response :success
    csrf = Nokogiri::HTML(response.body).at_css('meta[name="csrf-token"]')['content']
    origin = "https://#{ENV.fetch('APA_HOST')}"
    request_connection(headers: { 'Origin' => origin })
    assert_response :unprocessable_entity
    request_connection(headers: { 'Origin' => 'https://untrusted.example', 'X-CSRF-Token' => csrf })
    assert_response :unprocessable_entity
    request_connection(headers: { 'Origin' => origin, 'X-CSRF-Token' => csrf })
    assert_response :success
  ensure
    dashboard.allow_forgery_protection = previous_dashboard if dashboard
    if controller
      controller.allow_forgery_protection = previous_protection
      controller.forgery_protection_origin_check = previous_origin
    end
  end
end
