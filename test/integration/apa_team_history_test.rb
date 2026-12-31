require 'test_helper'

class ApaTeamHistoryTest < ActionDispatch::IntegrationTest
  setup do
    @owner = Apa::User.create!(email_address: 'history-owner@example.test', password: 'example-passphrase')
    @other = Apa::User.create!(email_address: 'history-other@example.test', password: 'example-passphrase')
    @team = @owner.teams.create!(name: 'Example Team')
    host! ENV.fetch('APA_HOST')
  end

  def login(user)
    post '/login', params: { email_address: user.email_address, password: 'example-passphrase' },
                   headers: { 'REMOTE_ADDR' => "198.18.1.#{(user.id % 250) + 1}" }
    assert_response :see_other
  end

  def input(**changes)
    { confirmed: true, history: { team_id: @team.id, team_name: nil, year: 2025, season: 'fall',
                                  session_points: 90, matches_played: 12, matches_won: 7, matches_tied: 1, division_rank: 3 }.merge(changes) }
  end

  test 'history is ordered by year and season and calculates team win rate and losses' do
    get '/api/team-history'
    assert_response :unauthorized
    login(@owner)
    post '/api/team-history', params: input, as: :json
    assert_response :created
    assert_equal 58.3, response.parsed_body['result']['win_rate']
    assert_equal 4, response.parsed_body['result']['matches_lost']
    assert_equal 'manual', response.parsed_body['result']['source']
    post '/api/team-history', params: input(season: 'spring', matches_tied: nil), as: :json
    assert_response :created
    assert_nil response.parsed_body['result']['matches_lost']
    post '/api/team-history',
         params: input(year: 2026, season: 'summer', matches_played: 0, matches_won: 0, matches_tied: 0), as: :json
    assert_response :created
    assert_nil response.parsed_body['result']['win_rate']
    get '/api/team-history'
    assert_response :success
    assert_includes response.headers['Cache-Control'], 'no-store'
    assert_equal([[2026, 'summer'], [2025, 'fall'], [2025, 'spring']], response.parsed_body['teams'].first['sessions'].map do |s|
      [s['year'], s['season']]
    end)
  end

  test 'can save past team without creating a fictitious roster' do
    login(@owner)
    post '/api/team-history',
         params: input(team_id: nil, team_name: 'Former Team', matches_played: nil, matches_won: nil, matches_tied: nil), as: :json
    assert_response :created
    past = @owner.teams.find_by!(name: 'Former Team')
    assert_empty past.team_players
    assert_equal 90, past.team_session_results.first.session_points
    assert_nil response.parsed_body['result']['win_rate']
    post '/api/team-history', params: input(team_id: nil, team_name: 'Invalid Team', matches_won: 13), as: :json
    assert_response :unprocessable_entity
    assert_not @owner.teams.exists?(name: 'Invalid Team')
  end

  test 'invalid results and duplicate sessions are rejected' do
    login(@owner)
    [input(matches_won: 13), input(matches_tied: 6), input(matches_played: nil), input(session_points: -1),
     input(division_rank: 0), input(year: '2025'), input(season: 'winter'), input(external_id: 'not accepted'),
     input(matches_played: nil, matches_won: nil, matches_tied: nil, session_points: nil, division_rank: nil),
     input.merge(confirmed: false)].each do |payload|
      post '/api/team-history', params: payload, as: :json
      assert_response :unprocessable_entity
    end
    assert_empty @team.team_session_results
    post '/api/team-history', params: input, as: :json
    assert_response :created
    post '/api/team-history', params: input, as: :json
    assert_response :unprocessable_entity
    assert_equal 1, @team.team_session_results.count
  end

  test 'history is owner scoped and isolated from public host' do
    login(@owner)
    post '/api/team-history', params: input, as: :json
    assert_response :created
    delete '/logout'
    login(@other)
    get '/api/team-history'
    assert_equal [], response.parsed_body['teams']
    post '/api/team-history', params: input(year: 2024), as: :json
    assert_response :not_found
    assert_equal 1, @team.team_session_results.count
    host! 'luismercado.com'
    get '/api/team-history'
    assert_response :not_found
  end

  test 'history payload is filtered' do
    filter = ActiveSupport::ParameterFilter.new(Rails.application.config.filter_parameters)
    assert_equal '[FILTERED]', filter.filter(input)[:history]
  end

  test 'history creation needs same-origin CSRF' do
    https!
    login(@owner)
    controllers = [Apa::DashboardController, Apa::TeamHistoryController]
    previous = controllers.map { |c| [c, c.allow_forgery_protection, c.forgery_protection_origin_check] }
    controllers.each do |c|
      c.allow_forgery_protection = true
      c.forgery_protection_origin_check = true
    end
    get '/history'
    assert_response :success
    csrf = Nokogiri::HTML(response.body).at_css('meta[name="csrf-token"]')['content']
    origin = "https://#{ENV.fetch('APA_HOST')}"
    post '/api/team-history', params: input, as: :json, headers: { 'Origin' => origin }
    assert_response :unprocessable_entity
    post '/api/team-history', params: input, as: :json, headers: { 'Origin' => 'https://untrusted.example', 'X-CSRF-Token' => csrf }
    assert_response :unprocessable_entity
    post '/api/team-history', params: input, as: :json, headers: { 'Origin' => origin, 'X-CSRF-Token' => csrf }
    assert_response :created
  ensure
    previous&.each do |c, protection, origin_check|
      c.allow_forgery_protection = protection
      c.forgery_protection_origin_check = origin_check
    end
  end
end
