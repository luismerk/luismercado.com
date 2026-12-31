require 'test_helper'

class ApaProfileEndpointsTest < ActionDispatch::IntegrationTest
  setup do
    host! ENV.fetch('APA_HOST')
    @owner = Apa::User.create!(email_address: 'profile-owner@example.test', password: 'example-passphrase',
                               role: :member)
    @other = Apa::User.create!(email_address: 'profile-other@example.test', password: 'example-passphrase',
                               role: :member)
    @season = Apa::HistorySession.create!(owner: @owner, external_id: '101', name: 'Fall', year: 2026)
    @home = Apa::HistoryTeam.create!(owner: @owner, session: @season, external_id: '201', name: 'Home')
    @away = Apa::HistoryTeam.create!(owner: @owner, session: @season, external_id: '202', name: 'Away')
    @members = [@home, @away].each_with_index.map do |team, i|
      player = Apa::HistoryPlayer.create!(owner: @owner, alias_external_id: (301 + i).to_s, name: "Player #{i}")
      Apa::HistoryMembership.create!(team: team, player: player, external_id: (401 + i).to_s)
    end
    @match = Apa::HistoryTeamMatch.create!(session: @season, home_team: @home, away_team: @away, external_id: '501',
                                           starts_at: 3.days.ago, week: 1, home_points: 8, away_points: 5, scores_imported_at: Time.current)
    Apa::HistoryPlayerMatch.create!(team_match: @match, position: 1, home_membership: @members[0],
                                    away_membership: @members[1], home_skill_level: 3, away_skill_level: 4, home_racks: 2, away_racks: 1, home_points: 2, away_points: 1, winner_side: 'home')
  end

  def login(user)
    post '/login', params: { email_address: user.email_address, password: 'example-passphrase' },
                   headers: { 'REMOTE_ADDR' => "198.18.3.#{(user.id % 250) + 1}" }
    assert_response :see_other
  end

  test 'player directory and profile agree on imported scores and skill levels' do
    login(@owner)
    get '/api/players'
    assert_response :success
    players = response.parsed_body.fetch('players').index_by { |p| p.fetch('alias_external_id') }
    assert_equal [1, 1, 2, 3], players.fetch('301').values_at('played', 'wins', 'points', 'skill_level')
    assert_equal [1, 0, 1, 4], players.fetch('302').values_at('played', 'wins', 'points', 'skill_level')
    get '/api/players/301'
    assert_response :success
    score = response.parsed_body.fetch('scores').sole
    assert_equal ['302', 2, 1, true], score.values_at('opponent_alias_external_id', 'points', 'opponent_points', 'won')
    assert_equal ['101', 'Fall', 2026, '501', 1],
                 score.values_at('session_external_id', 'session_name', 'session_year', 'match_external_id',
                                 'match_position')
    assert_equal '201', response.parsed_body.fetch('memberships').sole.fetch('team_external_id')
  end

  test 'current roster skills override match history without changing results' do
    player = Apa::HistoryPlayer.create!(owner: @owner, alias_external_id: '303', name: 'New player')
    Apa::HistoryMembership.create!(team: @home, player: player, external_id: '403')
    snapshot = Apa::LeagueSnapshot.create!(owner: @owner, synced_at: Time.current, teams: [
                                             { external_id: '201', in_latest_sync: true, players: [
                                               { alias_external_id: '301', skill_level: 5 }, { alias_external_id: '302', skill_level: 2 },
                                               { alias_external_id: '303', skill_level: 4 }
                                             ] },
                                             { external_id: '999', in_latest_sync: false,
                                               players: [{ alias_external_id: '301', skill_level: 7 }] }
                                           ])
    login(@owner)
    get '/api/players'
    assert_response :success
    players = response.parsed_body.fetch('players').index_by { |p| p.fetch('alias_external_id') }
    assert_equal([5, 2, 4], %w[301 302 303].map { |id| players.fetch(id).fetch('skill_level') })
    assert_equal [1, 1, 2], players.fetch('301').values_at('played', 'wins', 'points')
    assert_equal 0, players.fetch('303').fetch('played')
    get '/api/players/301'
    assert_response :success
    assert_equal [5, 'roster'], response.parsed_body.values_at('skill_level', 'skill_level_source')
    assert_equal 3, response.parsed_body.fetch('scores').sole.fetch('skill_level')
    get '/api/players/303'
    assert_response :success
    assert_equal [4, 'roster'], response.parsed_body.values_at('skill_level', 'skill_level_source')
    assert_empty response.parsed_body.fetch('scores')
    snapshot.update!(teams: snapshot.teams.map { |team| team.merge('in_latest_sync' => false) })
    get '/api/players/301'
    assert_response :success
    assert_equal [3, 'history'], response.parsed_body.values_at('skill_level', 'skill_level_source')
  end

  test 'conflicting roster skills fall back to history and remain owner scoped' do
    Apa::LeagueSnapshot.create!(owner: @owner, synced_at: Time.current, teams: [
                                  { external_id: '201', in_latest_sync: true,
                                    players: [{ alias_external_id: '301', skill_level: 5 }] },
                                  { external_id: '202', in_latest_sync: true,
                                    players: [{ alias_external_id: '301', skill_level: 6 }] }
                                ])
    Apa::LeagueSnapshot.create!(owner: @other, synced_at: Time.current, teams: [
                                  { external_id: '201', in_latest_sync: true, players: [{ alias_external_id: '301', skill_level: 7 }, { alias_external_id: '302', skill_level: 7 }] }
                                ])
    login(@owner)
    get '/api/players'
    assert_response :success
    players = response.parsed_body.fetch('players').index_by { |p| p.fetch('alias_external_id') }
    assert_equal [3, 'history'], players.fetch('301').values_at('skill_level', 'skill_level_source')
    assert_equal [4, 'history'], players.fetch('302').values_at('skill_level', 'skill_level_source')
  end

  test 'historical team profiles orient scores and individual results to selected side' do
    login(@owner)
    get '/api/history-teams'
    assert_response :success
    assert_equal %w[201 202], response.parsed_body.fetch('teams').map { |t| t.fetch('external_id') }.sort
    assert(response.parsed_body.fetch('teams').all? { |t| t.fetch('session_completed') })
    [['201', true, 8, 5, '301', 2, true],
     ['202', false, 5, 8, '302', 1, false]].each do |id, home, points, against, alias_id, individual_points, won|
      get "/api/history-teams/#{id}"
      assert_response :success
      body = response.parsed_body
      assert_equal [home, points, against], body.fetch('matches').sole.values_at('home', 'points', 'opponent_points')
      assert_equal [alias_id, individual_points, won],
                   body.fetch('individual_results').fetch('501').sole.values_at('alias_external_id', 'points', 'won')
      assert_equal [1, won ? 1 : 0, individual_points], body.fetch('players').sole.values_at('played', 'wins', 'points')
    end
  end

  test "profiles require authentication and never expose another owner's records" do
    get '/api/players/301'
    assert_response :unauthorized
    get '/api/history-teams/201'
    assert_response :unauthorized
    login(@other)
    get '/api/players'
    assert_response :success
    assert_empty response.parsed_body.fetch('players')
    get '/api/history-teams'
    assert_response :success
    assert_empty response.parsed_body.fetch('teams')
    get '/api/players/301'
    assert_response :not_found
    get '/api/history-teams/201'
    assert_response :not_found
  end
  test 'membership-only sessions retain year and stable identity without fabricating scores' do
    season = Apa::HistorySession.create!(owner: @owner, external_id: '102', name: 'Fall', year: 2025)
    team = Apa::HistoryTeam.create!(owner: @owner, session: season, external_id: '203', name: 'Home')
    Apa::HistoryMembership.create!(team: team, player: @members[0].player, external_id: '403')
    login(@owner)
    get '/api/players/301'
    assert_response :success
    body = response.parsed_body
    assert_equal [['101', 'Fall', 2026], ['102', 'Fall', 2025]], body.fetch('memberships').map { |row|
      row.values_at('session_external_id', 'session_name', 'session_year')
    }.sort
    assert_equal 1, body.fetch('scores').length
    get '/api/players'
    assert_response :success
    player = response.parsed_body.fetch('players').find { |row| row['alias_external_id'] == '301' }
    assert_equal [2025, 2026], player.fetch('memberships').map { |row| row.fetch('session_year') }.sort
    assert_equal 1, player.fetch('played')
  end
  test 'identical provider aliases across owners resolve only local memberships and scores' do
    season = Apa::HistorySession.create!(owner: @other, external_id: '101', name: 'Fall', year: 2026)
    team = Apa::HistoryTeam.create!(owner: @other, session: season, external_id: '201', name: "Other owner's team")
    player = Apa::HistoryPlayer.create!(owner: @other, alias_external_id: '301', name: "Other owner's player")
    Apa::HistoryMembership.create!(team: team, player: player, external_id: '401')
    login(@other)
    get '/api/players/301'
    assert_response :success
    assert_equal player.name, response.parsed_body.fetch('name')
    assert_equal team.name, response.parsed_body.fetch('memberships').sole.fetch('team_name')
    assert_empty response.parsed_body.fetch('scores')
    get '/api/players'
    assert_response :success
    assert_equal [player.name, 0, 0], response.parsed_body.fetch('players').sole.values_at('name', 'played', 'points')
  end
  test 'unrated results count without replacing established ratings' do
    match = Apa::HistoryTeamMatch.create!(session: @season, home_team: @home, away_team: @away, external_id: '502',
                                          starts_at: 1.day.ago, home_points: 8, away_points: 5, scores_imported_at: Time.current)
    Apa::HistoryPlayerMatch.create!(team_match: match, position: 1, home_membership: @members[0],
                                    away_membership: @members[1], home_skill_level: 0, away_skill_level: 4, home_racks: 2, away_racks: 1, home_points: 2, away_points: 1, winner_side: 'home')
    login(@owner)
    get '/api/players'
    assert_response :success
    player = response.parsed_body.fetch('players').find { |row| row['alias_external_id'] == '301' }
    assert_equal [2, 2, 4, 3], player.values_at('played', 'wins', 'points', 'skill_level')
    get '/api/players/301'
    assert_response :success
    assert_equal [3, 'history'], response.parsed_body.values_at('skill_level', 'skill_level_source')
    assert_equal([0, 3], response.parsed_body.fetch('scores').map { |row| row.fetch('skill_level') })
    Apa::LeagueSnapshot.create!(owner: @owner, synced_at: Time.current,
                                teams: [{ external_id: '201', players: [{ alias_external_id: '301', skill_level: 5 }] }])
    get '/api/players/301'
    assert_response :success
    assert_equal [5, 'roster'], response.parsed_body.values_at('skill_level', 'skill_level_source')
  end
end
