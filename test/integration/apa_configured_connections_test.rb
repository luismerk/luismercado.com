require 'test_helper'
require 'minitest/mock'

class ApaConfiguredConnectionsTest < ActionDispatch::IntegrationTest
  setup do
    @owner = Apa::User.create!(email_address: 'configured-owner@example.test', password: 'example-passphrase',
                               role: :admin)
    @other = Apa::User.create!(email_address: 'configured-other@example.test', password: 'example-passphrase',
                               role: :admin)
    @keys = %w[APA_API_ENABLED APA_API_OWNER_EMAIL APA_API_AUTHORIZATION APA_API_ROSTER_ENABLED
               APA_TEMPORARY_CONNECTION_ENABLED APA_TEMPORARY_ROSTER_ENABLED]
    @old_env = @keys.to_h { |key| [key, ENV.fetch(key, nil)] }
    ENV.update('APA_API_ENABLED' => 'true', 'APA_API_OWNER_EMAIL' => @owner.email_address,
               'APA_API_AUTHORIZATION' => 'synthetic-configured-token', 'APA_API_ROSTER_ENABLED' => 'true',
               'APA_TEMPORARY_CONNECTION_ENABLED' => 'false', 'APA_TEMPORARY_ROSTER_ENABLED' => 'false')
    @calls = []
    @client = Apa::ConfiguredConnection.new(transport: lambda { |request|
      assert_equal 'synthetic-configured-token', request['Authorization']
      call = JSON.parse(request.body).sole
      @calls << call['operationName']
      team = { id: 12, name: 'Synthetic Team', division: { type: 'EIGHT' } }
      data = case call['operationName']
             when 'CaptainOwnTeams' then { viewer: { __typename: 'Member',
                                                     teams: [team,
                                                             { id: 98, name: 'Nine', division: { type: 'NINE' } }] } }
             when 'CaptainOwnTeamRoster' then { team: team.merge(roster: [{ displayName: 'Player A', skillLevel: 4 }]) }
             else flunk 'Unexpected outbound operation'
             end
      [200, JSON.generate(data: data)]
    })
    host! ENV.fetch('APA_HOST')
  end

  teardown do
    @old_env.each { |key, value| ENV[key] = value } if @old_env
  end

  def sign_in(user)
    post '/login', params: { email_address: user.email_address, password: 'example-passphrase' },
                   headers: { 'REMOTE_ADDR' => "198.18.2.#{(user.id % 250) + 1}" }
    assert_response :see_other
  end

  def request_api(path = '/api/connected-teams', body = {}, headers: {})
    Apa::ConfiguredConnection.stub(:new, @client) do
      post path, params: body, as: :json, headers: headers
    end
  end

  test 'only the bound owner can automatically load teams and roster with stored supported credential' do
    sign_in(@owner)
    get '/team'
    assert_select '#apa-root[data-configured-connection="true"]'
    assert_not_includes response.body, 'synthetic-configured-token'
    assert_no_difference(['Apa::Team.count', 'Apa::TeamPlayer.count']) do
      request_api
      assert_response :success
      assert_equal(['Synthetic Team'], response.parsed_body['teams'].map { |team| team['name'] })
      assert_equal true, response.parsed_body['roster_enabled']
      assert_includes response.headers['Cache-Control'], 'no-store'
      assert_not_includes response.body, 'synthetic-configured-token'
      request_api('/api/connected-teams/roster', { roster: { team_id: '12' } })
      assert_response :success
      assert_equal 'apa_configured', response.parsed_body.dig('roster', 'source')
      assert_equal [{ 'name' => 'Player A', 'skill_level' => 4 }], response.parsed_body.dig('roster', 'players')
      assert_equal false, response.parsed_body['saved']
      assert_not_includes response.body, 'synthetic-configured-token'
    end
    assert_equal %w[CaptainOwnTeams CaptainOwnTeams CaptainOwnTeamRoster], @calls
  end

  test 'repeated team refreshes and roster selections do not share a three-request cooldown' do
    sign_in(@owner)
    4.times do
      request_api
      assert_response :success
      request_api('/api/connected-teams/roster', { roster: { team_id: '12' } })
      assert_response :success
      assert_equal 'apa_configured', response.parsed_body.dig('roster', 'source')
    end
    assert_equal %w[CaptainOwnTeams CaptainOwnTeams CaptainOwnTeamRoster] * 4, @calls
  end

  test 'configured connection still respects upstream rate limits' do
    sign_in(@owner)
    throttled = Apa::ConfiguredConnection.new(transport: ->(_request) { [429, ''] })
    Apa::ConfiguredConnection.stub(:new, throttled) do
      post '/api/connected-teams', params: {}, as: :json
    end
    assert_response :too_many_requests
    assert_includes response.parsed_body['error'], 'APA is rate limiting'
  end

  test 'no caller-selected credentials, queries or unowned team calls' do
    sign_in(@owner)
    request_api('/api/connected-teams', { temporary_token: 'synthetic-untrusted' })
    assert_response :unprocessable_entity
    request_api('/api/connected-teams/roster', { roster: { team_id: '12', query: 'anything' } })
    assert_response :unprocessable_entity
    assert_empty @calls
    request_api('/api/connected-teams/roster', { roster: { team_id: '13' } })
    assert_response :forbidden
    assert_equal ['CaptainOwnTeams'], @calls
  end

  test 'unauthenticated and different admins cannot access owner data' do
    request_api
    assert_response :unauthorized
    sign_in(@other)
    get '/team'
    assert_select '#apa-root[data-configured-connection="false"]'
    request_api
    assert_response :not_found
    assert_empty @calls
  end

  test 'disabled configuration and missing credential fail closed' do
    sign_in(@owner)
    ENV['APA_API_ENABLED'] = 'false'
    request_api
    assert_response :not_found
    ENV['APA_API_ENABLED'] = 'true'
    ENV.delete('APA_API_AUTHORIZATION')
    request_api
    assert_response :service_unavailable
    assert_empty @calls
  end

  test 'roster has an independent rollout gate' do
    sign_in(@owner)
    ENV['APA_API_ROSTER_ENABLED'] = 'false'
    request_api('/api/connected-teams/roster', { roster: { team_id: '12' } })
    assert_response :service_unavailable
    assert_empty @calls
  end

  test 'public host and GET do not expose configured calls' do
    sign_in(@owner)
    get '/api/connected-teams'
    assert_response :not_found
    host! 'luismercado.com'
    request_api
    assert_response :not_found
    assert_empty @calls
  end

  test 'requires CSRF protection and same origin' do
    https!
    sign_in(@owner)
    controller = Apa::ConfiguredConnectionsController
    dashboard = Apa::DashboardController
    old_dashboard = dashboard.allow_forgery_protection
    old_protection = controller.allow_forgery_protection
    old_origin = controller.forgery_protection_origin_check
    dashboard.allow_forgery_protection = true
    controller.allow_forgery_protection = true
    controller.forgery_protection_origin_check = true
    get '/team'
    csrf = Nokogiri::HTML(response.body).at_css('meta[name="csrf-token"]')['content']
    origin = "https://#{ENV.fetch('APA_HOST')}"
    request_api(headers: { 'Origin' => origin })
    assert_response :unprocessable_entity
    request_api(headers: { 'Origin' => 'https://untrusted.example', 'X-CSRF-Token' => csrf })
    assert_response :unprocessable_entity
    assert_empty @calls
    request_api(headers: { 'Origin' => origin, 'X-CSRF-Token' => csrf })
    assert_response :success
  ensure
    dashboard.allow_forgery_protection = old_dashboard if dashboard
    if controller
      controller.allow_forgery_protection = old_protection
      controller.forgery_protection_origin_check = old_origin
    end
  end
  test 'reports provider token expiry instead of an unexpected response' do
    sign_in(@owner)
    expired = Apa::ConfiguredConnection.new(transport: lambda { |_request|
      [200, JSON.generate([{ errors: [{ message: 'private', extensions: { code: 'TOKEN_EXPIRED' } }], data: nil }])]
    })
    Apa::ConfiguredConnection.stub(:new, expired) do
      post '/api/connected-teams', params: {}, as: :json
    end
    assert_response :bad_gateway
    assert_includes response.parsed_body['error'], 'expired'
    assert_not_includes response.body, 'private'
    assert_not_includes response.body, 'synthetic-configured-token'
  end
  test 'configured and temporary connection flags remain independent for owner troubleshooting' do
    sign_in(@owner)
    ENV['APA_TEMPORARY_CONNECTION_ENABLED'] = 'true'
    ENV['APA_TEMPORARY_ROSTER_ENABLED'] = 'true'
    get '/team'
    assert_select '#apa-root[data-configured-connection="true"][data-temporary-connection="true"][data-temporary-roster="true"]'
    assert_not_includes response.body, 'synthetic-configured-token'
    ENV['APA_TEMPORARY_CONNECTION_ENABLED'] = 'false'
    get '/team'
    assert_select '#apa-root[data-configured-connection="true"][data-temporary-connection="false"][data-temporary-roster="false"]'
  end
end
