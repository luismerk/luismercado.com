require 'test_helper'

class ApaSavedDataReadTest < ActionDispatch::IntegrationTest
  test 'read paths preserve saved legacy teams, rosters, observations and history' do
    owner = Apa::User.create!(email_address: 'legacy-reader@example.test', password: 'example-passphrase')
    team = owner.teams.create!(name: 'Example Team')
    player = team.team_players.create!(name: 'Example Player', skill_level: 3)
    session = team.team_session_results.create!(year: 2024, season: 'summer', session_points: 75)
    snapshot = team.team_stat_snapshots.create!(session_label: 'Example session', recorded_on: Date.new(2024, 7, 1))
    observation = snapshot.player_stat_snapshots.create!(team_player: player, skill_level: 3, matches_played: 4,
                                                         matches_won: 2)
    records = [team, player, session, snapshot, observation]
    before = records.map(&:attributes)

    host! ENV.fetch('APA_HOST')
    post '/login', params: { email_address: owner.email_address, password: 'example-passphrase' },
                   headers: { 'REMOTE_ADDR' => '198.18.4.1' }
    assert_response :see_other

    get '/api/teams'
    assert_response :success
    assert_includes response.headers['Cache-Control'], 'no-store'
    assert_equal player.id, response.parsed_body['teams'].first['players'].first['id']

    get '/api/team-history'
    assert_response :success
    result = response.parsed_body['teams'].first['sessions'].first
    assert_equal 75, result['session_points']
    assert_equal 'manual', result['source']
    assert_nil result['matches_played']

    get "/api/teams/#{team.id}/statistics"
    assert_response :success
    result = response.parsed_body['snapshots'].first['players'].first
    assert_equal 2, result['matches_won']
    assert_equal 50.0, result['win_rate']

    assert_equal(before, records.map { |record| record.reload.attributes })
  end
end
