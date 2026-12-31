require 'test_helper'
require 'minitest/mock'

class ApaTemporaryRostersTest < ActionDispatch::IntegrationTest
  setup do
    @admin = Apa::User.create!(email_address: 'live-roster-admin@example.test', password: 'example-passphrase',
                               role: :admin)
    @member = Apa::User.create!(email_address: 'live-roster-member@example.test', password: 'example-passphrase')
    @old_connection = ENV.fetch('APA_TEMPORARY_CONNECTION_ENABLED', nil)
    @old_roster = ENV.fetch('APA_TEMPORARY_ROSTER_ENABLED', nil)
    ENV['APA_TEMPORARY_CONNECTION_ENABLED'] = 'true'
    ENV['APA_TEMPORARY_ROSTER_ENABLED'] = 'true'
    @parameters = { confirmed: true, temporary_token: 'synthetic-token', roster: { team_id: '12' } }
    @requests = []
    @service = Apa::TemporaryConnection.new(transport: lambda { |request|
      assert_equal @parameters[:temporary_token], request['Authorization']
      operation = JSON.parse(request.body).sole['operationName']
      @requests << operation
      team = { id: 12, name: 'Example Team', division: { type: 'EIGHT' } }
      data = case operation
             when 'CaptainOwnTeams' then { viewer: { __typename: 'Member', teams: [team] } }
             when 'CaptainOwnTeamRoster' then { team: team.merge(roster: [{ displayName: 'Player A', skillLevel: 4 }]) }
             else flunk 'Unexpected upstream operation'
             end
      [200, JSON.generate(data: data)]
    })
    host! ENV.fetch('APA_HOST')
  end

  teardown do
    ENV['APA_TEMPORARY_CONNECTION_ENABLED'] = @old_connection
    ENV['APA_TEMPORARY_ROSTER_ENABLED'] = @old_roster
  end

  def sign_in(user)
    post '/login', params: { email_address: user.email_address, password: 'example-passphrase' },
                   headers: { 'REMOTE_ADDR' => "203.0.113.#{(user.id % 250) + 1}" }
    assert_response :see_other
  end

  def request_roster(parameters = @parameters, headers: {})
    Apa::TemporaryConnection.stub(:new, @service) do
      post '/api/temporary-connection/roster', params: parameters, as: :json, headers: headers
    end
  end

  test 'roster endpoint is unavailable by default including admin UI' do
    ENV.delete('APA_TEMPORARY_ROSTER_ENABLED')
    sign_in(@admin)
    get '/team'
    assert_select '#apa-root[data-temporary-connection="true"][data-temporary-roster="false"]'
    request_roster
    assert_response :not_found
    assert_empty @requests
  end

  test 'only administrators can use enabled roster endpoint' do
    request_roster
    assert_response :unauthorized
    sign_in(@member)
    get '/team'
    assert_select '#apa-root[data-temporary-roster="false"]'
    request_roster
    assert_response :forbidden
    assert_empty @requests
  end

  test 'authorized own-team preview returns only transient normalized roster' do
    sign_in(@admin)
    get '/team'
    assert_select '#apa-root[data-temporary-roster="true"]'
    request_roster
    assert_response :success
    assert_equal({ 'roster' => { 'source' => 'apa_temporary', 'format' => '8-ball',
                                 'team_name' => 'Example Team', 'players' => [{ 'name' => 'Player A', 'skill_level' => 4 }] },
                   'saved' => false }, response.parsed_body)
    assert_includes response.headers['Cache-Control'], 'no-store'
    assert_not_includes response.body, @parameters[:temporary_token]
    assert_equal %w[CaptainOwnTeams CaptainOwnTeamRoster], @requests
    filter = ActiveSupport::ParameterFilter.new(Rails.application.config.filter_parameters)
    filtered = filter.filter(@parameters)
    assert_equal '[FILTERED]', filtered[:temporary_token]
    assert_equal '[FILTERED]', filtered[:roster]
  end

  test 'roster uses the authorization remembered by the team test after reload' do
    sign_in(@admin)
    Apa::TemporaryConnection.stub(:new, @service) do
      post '/api/temporary-connection', params: @parameters.except(:roster), as: :json
    end
    assert_response :success
    get '/team'
    assert_select '#apa-root[data-temporary-authorization-mode="temporary"]'
    request_roster(@parameters.except(:temporary_token))
    assert_response :success
    assert_equal %w[CaptainOwnTeams CaptainOwnTeams CaptainOwnTeamRoster], @requests
  end

  test 'explicit team and roster requests have no separate controller cooldown' do
    sign_in(@admin)
    5.times do
      Apa::TemporaryConnection.stub(:new, @service) do
        post '/api/temporary-connection', params: @parameters.except(:roster), as: :json
      end
      assert_response :success
      request_roster
      assert_response :success
    end
    assert_equal %w[CaptainOwnTeams CaptainOwnTeams CaptainOwnTeamRoster] * 5, @requests
  end

  test 'upstream throttling and unavailable responses are preserved' do
    sign_in(@admin)
    [[429, 'apa_throttled', :too_many_requests],
     [503, 'apa_unavailable', :bad_gateway]].each do |status, code, expected|
      service = Apa::TemporaryConnection.new(transport: ->(*) { [status, 'private response'] })
      Apa::TemporaryConnection.stub(:new, service) do
        post '/api/temporary-connection/roster', params: @parameters, as: :json
      end
      assert_response expected
      assert_equal code, response.parsed_body['code']
      assert_not_includes response.body, 'private response'
    end
  end

  test 'expired credential on roster membership check is identified and no roster is requested' do
    sign_in(@admin)
    expired = Apa::TemporaryConnection.new(transport: lambda { |request|
      @requests << JSON.parse(request.body).sole['operationName']
      [200, JSON.generate(errors: [{ extensions: { code: 'TOKEN_EXPIRED' } }])]
    })
    Apa::TemporaryConnection.stub(:new, expired) do
      post '/api/temporary-connection/roster', params: @parameters, as: :json
    end
    assert_response :unprocessable_entity
    assert_equal 'credential_expired', response.parsed_body['code']
    assert_equal ['CaptainOwnTeams'], @requests
    assert_not_includes response.body, @parameters[:temporary_token]
  end

  test 'rejects missing confirmation, caller query, and team outside viewer list' do
    sign_in(@admin)
    request_roster(@parameters.merge(confirmed: false))
    assert_response :unprocessable_entity
    request_roster(@parameters.merge(roster: { team_id: '12', query: 'mutation' }))
    assert_response :unprocessable_entity
    assert_empty @requests
    request_roster(@parameters.merge(roster: { team_id: '13' }))
    assert_response :forbidden
    assert_equal ['CaptainOwnTeams'], @requests
  end

  test 'public host, GET and non-JSON are rejected' do
    sign_in(@admin)
    post '/api/temporary-connection/roster', params: @parameters
    assert_response :unsupported_media_type
    get '/api/temporary-connection/roster'
    assert_response :not_found
    host! 'luismercado.com'
    request_roster
    assert_response :not_found
    assert_empty @requests
  end

  test 'real CSRF token and same origin are required' do
    https!
    sign_in(@admin)
    controller = Apa::TemporaryConnectionsController
    dashboard = Apa::DashboardController
    old_dashboard = dashboard.allow_forgery_protection
    old_protection = controller.allow_forgery_protection
    old_origin = controller.forgery_protection_origin_check
    dashboard.allow_forgery_protection = true
    controller.allow_forgery_protection = true
    controller.forgery_protection_origin_check = true
    get '/team'
    assert_response :success
    csrf = Nokogiri::HTML(response.body).at_css('meta[name="csrf-token"]')['content']
    origin = "https://#{ENV.fetch('APA_HOST')}"
    request_roster(headers: { 'Origin' => origin })
    assert_response :unprocessable_entity
    request_roster(headers: { 'Origin' => 'https://untrusted.example', 'X-CSRF-Token' => csrf })
    assert_response :unprocessable_entity
    assert_empty @requests
    request_roster(headers: { 'Origin' => origin, 'X-CSRF-Token' => csrf })
    assert_response :success
  ensure
    dashboard.allow_forgery_protection = old_dashboard if dashboard
    if controller
      controller.allow_forgery_protection = old_protection
      controller.forgery_protection_origin_check = old_origin
    end
  end
end
