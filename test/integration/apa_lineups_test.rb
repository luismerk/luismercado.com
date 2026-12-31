require 'test_helper'

class ApaLineupsIntegrationTest < ActionDispatch::IntegrationTest
  setup do
    @owner = Apa::User.create!(email_address: 'lineups-owner@example.test', password: 'example-passphrase',
                               role: :captain)
    @other = Apa::User.create!(email_address: 'lineups-other@example.test', password: 'example-passphrase',
                               role: :captain)
    @team = @owner.teams.create!(name: 'Example Team')
    [7, 6, 4, 3, 3, nil].each_with_index do |level, index|
      @team.team_players.create!(name: "Example Player #{index}", skill_level: level)
    end
    host! ENV.fetch('APA_HOST')
  end

  def login(user)
    post '/login', params: { email_address: user.email_address, password: 'example-passphrase' },
                   headers: { 'REMOTE_ADDR' => "198.18.2.#{(user.id % 250) + 1}" }
    assert_response :see_other
  end

  test 'private read-only combinations include local IDs and include provisional levels' do
    get "/api/teams/#{@team.id}/lineups"
    assert_response :unauthorized
    login(@owner)
    assert_no_difference('Apa::TeamPlayer.count') do
      get "/api/teams/#{@team.id}/lineups"
    end
    assert_response :success
    assert_includes response.headers['Cache-Control'], 'no-store'
    result = response.parsed_body
    assert_equal @team.id, result['team']['id']
    assert_equal 6, result['team']['players'].size
    assert_equal([23, 23, 23, 22, 20, 19], result['combinations'].map { |row| row['total_skill'] })
    assert_equal @team.team_players.order(:id).first(5).map(&:id), result['combinations'].first['player_ids']
  end

  test 'history-only teams have no combinations' do
    login(@owner)
    past = @owner.teams.create!(name: 'Former Team')
    get "/api/teams/#{past.id}/lineups"
    assert_response :success
    assert_equal [], response.parsed_body['combinations']
  end

  test 'practice-only accounts cannot access captain lineup data even for an owned team' do
    practice_user = Apa::User.create!(email_address: 'lineups-practice@example.test', password: 'example-passphrase',
                                      role: :practice_only)
    practice_team = practice_user.teams.create!(name: 'Example Practice Team')
    login(practice_user)
    get "/api/teams/#{practice_team.id}/lineups"
    assert_response :forbidden
  end

  test 'member cannot access captain lineups or admin analytics' do
    @owner.update!(role: :member)
    login(@owner)
    get "/api/teams/#{@team.id}/lineups"
    assert_response :forbidden
    get '/api/prediction-dataset'
    assert_response :forbidden
    get '/api/history-integrity'
    assert_response :forbidden
  end

  test "other owner's team and public host are isolated" do
    login(@other)
    get "/api/teams/#{@team.id}/lineups"
    assert_response :not_found
    host! 'luismercado.com'
    get "/api/teams/#{@team.id}/lineups"
    assert_response :not_found
  end
end
