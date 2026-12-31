require 'test_helper'

class ApaOwnTeamStatisticsTest < ActionDispatch::IntegrationTest
  setup do
    @owner = Apa::User.create!(email_address: 'stats-owner@example.test', password: 'example-passphrase')
    @other = Apa::User.create!(email_address: 'stats-other@example.test', password: 'example-passphrase')
    @team_input = { confirmed: true, roster: { team_name: 'Example Team', players: [
      { name: 'Player A', skill_level: 3 }, { name: 'Player A', skill_level: nil }
    ] } }
    host! ENV.fetch('APA_HOST')
  end

  def login(user)
    post '/login', params: { email_address: user.email_address, password: 'example-passphrase' },
                   headers: { 'REMOTE_ADDR' => "198.18.0.#{(user.id % 250) + 1}" }
    assert_response :see_other
  end

  def create_team
    post '/api/teams', params: @team_input, as: :json
    assert_response :created
    @owner.teams.find(response.parsed_body['team']['id'])
  end

  def stats(team, date: '2026-01-01')
    first, second = team.team_players.order(:id)
    { confirmed: true, statistics: { session_label: 'Spring', recorded_on: date, session_points: 8,
                                     players: [
                                       { player_id: first.id, skill_level: 3, matches_played: 4, matches_won: 3 },
                                       { player_id: second.id, skill_level: nil, matches_played: nil, matches_won: nil }
                                     ] } }
  end

  test 'own team roster has stable local player identities and no public access' do
    get '/api/teams'
    assert_response :unauthorized
    login(@owner)
    team = create_team
    assert_equal 2, team.team_players.size
    assert_equal 2, team.team_players.pluck(:id).uniq.size
    assert_equal ['Player A', 'Player A'], team.team_players.order(:id).pluck(:name)
    get '/api/teams'
    assert_response :success
    assert_equal([team.id], response.parsed_body['teams'].map { |record| record['id'] })
    assert_includes response.headers['Cache-Control'], 'no-store'
    host! 'luismercado.com'
    get '/api/teams'
    assert_response :not_found
  end

  test 'requires confirmation and rejects extra roster fields or duplicate teams' do
    login(@owner)
    post '/api/teams', params: @team_input.merge(confirmed: false), as: :json
    assert_response :unprocessable_entity
    post '/api/teams', params: @team_input.merge(roster: @team_input[:roster].merge(external_id: 'not accepted')),
                       as: :json
    assert_response :unprocessable_entity
    assert_empty @owner.teams
    create_team
    post '/api/teams', params: @team_input, as: :json
    assert_response :unprocessable_entity
    assert_equal 1, @owner.teams.count
  end

  test 'manual snapshots retain history and calculate win rate only from known counts' do
    login(@owner)
    team = create_team
    path = "/api/teams/#{team.id}/statistics"
    post path, params: stats(team), as: :json
    assert_response :created
    snapshot = response.parsed_body['snapshot']
    assert_equal 'manual', snapshot['source']
    assert_equal 75.0, snapshot['players'].first['win_rate']
    assert_nil snapshot['players'].last['win_rate']
    assert_includes response.headers['Cache-Control'], 'no-store'
    input = stats(team, date: '2026-01-08')
    input[:statistics][:players][0].merge!(matches_played: 0, matches_won: 0)
    post path, params: input, as: :json
    assert_response :created
    assert_nil response.parsed_body['snapshot']['players'].first['win_rate']
    get path
    assert_response :success
    assert_equal(%w[2026-01-08 2026-01-01], response.parsed_body['snapshots'].map { |s| s['recorded_on'] })
    assert_equal 2, team.team_stat_snapshots.count
    post path, params: input, as: :json
    assert_response :unprocessable_entity
    assert_equal 2, team.team_stat_snapshots.count
  end

  test 'rejects invalid observations and players outside the selected own team atomically' do
    login(@owner)
    team = create_team
    other_team = @other.teams.create!(name: 'Other Team')
    outsider = other_team.team_players.create!(name: 'Player X')
    path = "/api/teams/#{team.id}/statistics"
    [
      ->(input) { input[:statistics][:players][0][:player_id] = outsider.id },
      ->(input) { input[:statistics][:players][0][:matches_won] = 5 },
      ->(input) { input[:statistics][:players][0][:matches_won] = nil },
      ->(input) { input[:statistics][:players][0][:skill_level] = 8 },
      ->(input) { input[:statistics][:players][1][:player_id] = input[:statistics][:players][0][:player_id] },
      ->(input) { input[:statistics][:recorded_on] = '2026-02-30' },
      ->(input) { input[:statistics][:opponent] = 'not accepted' }
    ].each do |mutate|
      input = stats(team)
      mutate.call(input)
      post path, params: input, as: :json
      assert_response :unprocessable_entity
    end
    assert_empty team.team_stat_snapshots
    assert_equal 0, Apa::PlayerStatSnapshot.count
  end

  test 'another signed-in account cannot read or modify own-team statistics' do
    login(@owner)
    team = create_team
    path = "/api/teams/#{team.id}/statistics"
    post path, params: stats(team), as: :json
    assert_response :created
    delete '/logout'
    login(@other)
    get '/api/teams'
    assert_equal [], response.parsed_body['teams']
    get path
    assert_response :not_found
    post path, params: stats(team, date: '2026-01-08'), as: :json
    assert_response :not_found
    assert_equal 1, team.team_stat_snapshots.count
  end

  test 'roster and statistics payloads are filtered' do
    filter = ActiveSupport::ParameterFilter.new(Rails.application.config.filter_parameters)
    assert_equal '[FILTERED]', filter.filter(@team_input)[:roster]
    assert_equal '[FILTERED]', filter.filter({ statistics: { session_label: 'private' } })[:statistics]
  end

  test 'requires same origin and actual CSRF for team and snapshot creation' do
    https!
    login(@owner)
    controllers = [Apa::DashboardController, Apa::TeamsController, Apa::TeamStatisticsController]
    previous = controllers.map { |c| [c, c.allow_forgery_protection, c.forgery_protection_origin_check] }
    controllers.each do |c|
      c.allow_forgery_protection = true
      c.forgery_protection_origin_check = true
    end
    get '/team'
    assert_response :success
    csrf = Nokogiri::HTML(response.body).at_css('meta[name="csrf-token"]')['content']
    origin = "https://#{ENV.fetch('APA_HOST')}"
    post '/api/teams', params: @team_input, as: :json, headers: { 'Origin' => origin }
    assert_response :unprocessable_entity
    post '/api/teams', params: @team_input, as: :json, headers: { 'Origin' => origin, 'X-CSRF-Token' => csrf }
    assert_response :created
    team = @owner.teams.find(response.parsed_body['team']['id'])
    path = "/api/teams/#{team.id}/statistics"
    post path, params: stats(team), as: :json, headers: { 'Origin' => 'https://untrusted.example', 'X-CSRF-Token' => csrf }
    assert_response :unprocessable_entity
    post path, params: stats(team), as: :json, headers: { 'Origin' => origin, 'X-CSRF-Token' => csrf }
    assert_response :created
  ensure
    previous&.each do |c, protection, origin_check|
      c.allow_forgery_protection = protection
      c.forgery_protection_origin_check = origin_check
    end
  end
end
