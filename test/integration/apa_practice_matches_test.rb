require 'test_helper'

class ApaPracticeMatchesTest < ActionDispatch::IntegrationTest
  setup do
    @test_number = self.class.runnable_methods.sort.index(name) + 1
    @user = Apa::User.create!(email_address: "practice-#{@test_number}@example.test", password: 'example-passphrase')
    host! ENV.fetch('APA_HOST')
    @path = '/api/practice-matches'
  end

  test 'actual lag is optional and independent of first breaker' do
    login
    match = create_match
    assert_nil match['lag_winner_name']
    match = change(match, 'record_lag', side: 'opponent')
    assert_equal match['opponent_name'], match['lag_winner_name']
    match = change(match, 'choose_breaker', breaker: 'player')
    assert_equal 'player', match['breaker']
    match = change(match, 'start_game')
    change(match, 'record_lag', side: 'player', expected: :unprocessable_entity)
    match = change(match, 'win', winner: 'player')
    assert_equal match['opponent_name'], match['lag_winner_name']
    assert_equal 'player', match['games'].first['breaker']
  end

  test 'requires authentication and isolates the public host' do
    get @path
    assert_response :unauthorized
    assert_includes response.headers['Cache-Control'], 'no-store'
    post @path, params: metadata, as: :json
    assert_response :unauthorized
    get '/practice'
    assert_redirected_to '/login'
    host! 'luismercado.com'
    get @path
    assert_response :not_found
    post @path, params: metadata, as: :json
    assert_response :not_found
  end

  test 'live scoring persists and asymmetric race automatically finishes' do
    login
    get '/practice'
    assert_response :success
    match = create_match(player_race_to: 2, opponent_race_to: 3)
    match = change(match, 'count', counter: 'player_defensive_shots', delta: 1)
    match = change(match, 'count', counter: 'opponent_defensive_shots', delta: 1)
    get @path
    assert_equal match, response.parsed_body['matches'].first
    match = change(match, 'win', winner: 'player')
    assert_equal 1, match['games'].first['innings']
    assert_equal 1, match['games'].first['player_defensive_shots']
    assert_equal 1, match['games'].first['opponent_defensive_shots']
    assert_equal 0, match['innings']
    assert_not match['finished']
    match = change(match, 'win', winner: 'opponent')
    match = change(match, 'win', winner: 'player')
    assert match['finished']
    assert_equal 'player', match['winner']
    assert_equal({ 'player' => 2, 'opponent' => 1 }, match['scores'])
    change(match, 'win', winner: 'player', expected: :unprocessable_entity)
    assert_equal 3, Apa::PracticeGame.count
    match = change(match, 'undo')
    assert_not match['finished']
    assert_equal 2, match['games'].length
  end

  test 'shooting turns persist and count only complete innings in both disciplines' do
    login
    %w[eight_ball nine_ball].each do |discipline|
      match = create_match(game_type: discipline, race_unit: 'racks')
      match = change(match, 'choose_breaker', breaker: 'opponent')
      match = change(match, 'start_game')
      assert_equal 'opponent', match['current_shooter']
      change(match, 'end_turn', side: 'player', expected: :unprocessable_entity)
      match = change(match, 'end_turn', side: 'opponent')
      assert_equal 0, match['innings']
      assert match['half_inning']
      assert_equal 'player', match['current_shooter']
      get @path
      assert_equal(match, response.parsed_body['matches'].find { |item| item['id'] == match['id'] })
      change(match, 'change_players', player_name: 'Other', opponent_name: 'Another', expected: :unprocessable_entity)
      match = change(match, 'end_turn', side: 'player')
      assert_equal 1, match['innings']
      assert_not match['half_inning']
      match = change(match, 'undo_turn')
      assert_equal 0, match['innings']
      assert_equal 'player', match['current_shooter']
      match = change(match, 'end_turn', side: 'player')
      match = change(match, 'end_turn', side: 'opponent')
      match = change(match, 'win', winner: 'player')
      assert_equal 1, match['games'].last['innings']
      assert_equal 0, match['innings']
      assert_nil match['current_shooter']
      match = change(match, 'undo')
      assert_equal 1, match['innings']
      assert match['half_inning']
      assert_equal 'player', match['current_shooter']
    end
  end

  test 'open-ended matches may tie, reopen, edit and delete' do
    login
    match = create_match
    match = change(match, 'win', winner: 'player')
    match = change(match, 'win', winner: 'opponent')
    match = change(match, 'finish')
    assert_equal 'tie', match['winner']
    match = change(match, 'edit_game', game_id: match['games'].last['id'], winner: 'player', innings: 6,
                                       player_defensive_shots: 2, opponent_defensive_shots: 1)
    assert_equal 'player', match['winner']
    match = change(match, 'edit_match', **metadata(opponent_name: 'Renamed opponent'))
    assert_equal 'Renamed opponent', match['opponent_name']
    match = change(match, 'reopen')
    assert_not match['finished']
    change(match, 'delete')
    assert_equal 0, @user.practice_matches.count
    assert_equal 0, Apa::PracticeGame.count
  end

  test 'race correction cannot put games after a winning target' do
    login
    match = create_match(player_race_to: 2, opponent_race_to: 2)
    match = change(match, 'win', winner: 'opponent')
    match = change(match, 'win', winner: 'player')
    match = change(match, 'win', winner: 'player')
    change(match, 'edit_game', game_id: match['games'].first['id'], winner: 'player', innings: 0,
                               player_defensive_shots: 0, opponent_defensive_shots: 0, expected: :unprocessable_entity)
    get @path
    assert_equal match, response.parsed_body['matches'].first
    corrected = change(match, 'edit_game', game_id: match['games'].last['id'], winner: 'opponent', innings: 4,
                                           player_defensive_shots: 1, opponent_defensive_shots: 0)
    assert_equal 'opponent', corrected['winner']
  end

  test 'rejects invalid data, stale writes, and unfinished game on manual finish' do
    login
    post @path, params: metadata(player_race_to: 2), as: :json
    assert_response :unprocessable_entity
    post @path, params: metadata(played_on: '2026-02-31'), as: :json
    assert_response :unprocessable_entity
    post @path, params: metadata
    assert_response :unsupported_media_type
    match = create_match
    change(match, 'count', counter: 'innings', delta: -1, expected: :unprocessable_entity)
    change(match, 'count', counter: 'user_id', delta: 1, expected: :unprocessable_entity)
    change(match, 'finish', expected: :unprocessable_entity)
    saved = change(match, 'count', counter: 'innings', delta: 1)
    change(match, 'win', winner: 'player', expected: :conflict)
    saved = change(saved, 'win', winner: 'player')
    saved = change(saved, 'count', counter: 'innings', delta: 1)
    change(saved, 'finish', expected: :unprocessable_entity)
    change(saved, 'undo', expected: :unprocessable_entity)
    get @path
    assert_equal saved, response.parsed_body['matches'].first
  end

  test "cannot see or mutate another user's practice records" do
    other = Apa::User.create!(email_address: 'other-practice@example.test', password: 'example-passphrase')
    other_match = other.practice_matches.create!(metadata)
    other_game = other_match.practice_games.create!(player_name: 'Me', opponent_name: 'Example opponent',
                                                    game_number: 1, winner: 'player', innings: 0, player_defensive_shots: 0, opponent_defensive_shots: 0)
    login
    get @path
    assert_empty response.parsed_body['matches']
    patch "#{@path}/#{other_match.id}", params: { action: 'delete', revision: 0 }, as: :json
    assert_response :not_found
    match = create_match
    change(match, 'edit_game', game_id: other_game.id, winner: 'opponent', innings: 1, player_defensive_shots: 0,
                               opponent_defensive_shots: 0, expected: :not_found)
    assert_equal 'player', other_game.reload.winner
  end

  test 'configurable self name and two other players keep individual game identities' do
    login
    patch '/api/practice-preference', params: { practice_display_name: 'Example self' }, as: :json
    assert_response :success
    assert_equal 'Example self', @user.reload.practice_display_name
    match = create_match(player_name: 'Example self', opponent_name: 'First rival')
    assert_equal 'Me', match['player_name']
    match = change(match, 'win', winner: 'player')
    match = change(match, 'change_players', player_name: 'First rival', opponent_name: 'Second rival')
    assert_equal 'Me', match['games'].first['player_name']
    assert_equal 'First rival', match['games'].first['opponent_name']
    match = change(match, 'choose_breaker', breaker: 'opponent')
    match = change(match, 'count', counter: 'opponent_defensive_shots', delta: 1)
    change(match, 'change_players', player_name: 'Me', opponent_name: 'Second rival', expected: :unprocessable_entity)
    match = change(match, 'win', winner: 'opponent')
    assert match['mixed_players']
    assert_equal 'First rival', match['games'].last['player_name']
    assert_equal 'Second rival', match['games'].last['opponent_name']
    assert_equal 1, match['games'].last['opponent_defensive_shots']
    match = change(match, 'change_players', player_name: 'Me', opponent_name: 'First rival')
    match = change(match, 'undo')
    assert_equal 'First rival', match['player_name']
    assert_equal 'Second rival', match['opponent_name']
    assert_equal 1, match['opponent_defensive_shots']
    match = change(match, 'win', winner: 'opponent')
    match = change(match, 'finish')
    assert match['finished']
    assert_nil match['winner']
    get @path
    assert_equal 'Example self', response.parsed_body['practice_display_name']
    assert_equal match, response.parsed_body['matches'].first
  end

  test 'fixed races reject player changes and mixed sessions cannot become fixed races' do
    login
    match = create_match(player_name: 'First player', opponent_name: 'Second player', player_race_to: 3,
                         opponent_race_to: 3)
    match = change(match, 'win', winner: 'player')
    change(match, 'change_players', player_name: 'Third player', opponent_name: 'Second player',
                                    expected: :unprocessable_entity)
    change(match, 'edit_match',
           **metadata(player_name: 'Third player', opponent_name: 'Second player', player_race_to: 3, opponent_race_to: 3), expected: :unprocessable_entity)
    change(match, 'edit_game', game_id: match['games'].first['id'], player_name: 'Third player',
                               opponent_name: 'Second player', winner: 'player', innings: 0, player_defensive_shots: 0, opponent_defensive_shots: 0, expected: :unprocessable_entity)
    match = create_match
    match = change(match, 'win', winner: 'player')
    match = change(match, 'change_players', player_name: 'Other player', opponent_name: 'Example opponent')
    match = change(match, 'win', winner: 'opponent')
    change(match, 'edit_match', **metadata(player_name: 'Other player', player_race_to: 3, opponent_race_to: 3),
expected: :unprocessable_entity)
    change(match, 'change_players', player_name: 'Me', opponent_name: 'me', expected: :unprocessable_entity)
    patch '/api/practice-preference', params: { practice_display_name: 'Other player' }, as: :json
    assert_response :unprocessable_entity
  end

  test '9-ball points race finishes after the rack and honors the first target reached' do
    login
    match = create_match(game_type: 'nine_ball', race_unit: 'points', player_race_to: 2, opponent_race_to: 2)
    match = change(match, 'point', side: 'player', delta: 1)
    match = change(match, 'point', side: 'player', delta: 1)
    assert_not match['finished']
    match = change(match, 'point', side: 'opponent', delta: 1)
    match = change(match, 'point', side: 'opponent', delta: 1)
    assert_not match['finished']
    match = change(match, 'win', winner: 'opponent')
    assert match['finished']
    assert_equal 'player', match['winner']
    assert_equal 'opponent', match['games'].last['winner']
    assert_equal '112222', match['games'].last['point_order']
    assert_equal({ 'player' => 2, 'opponent' => 4 }, match['points'])
    assert_equal({ 'player' => 0, 'opponent' => 1 }, match['scores'])
    match = change(match, 'undo')
    assert_not match['finished']
    assert_equal '1122', match['point_order']
    match = change(match, 'win', winner: 'opponent')
    match = change(match, 'edit_game', game_id: match['games'].last['id'], winner: 'opponent', innings: 1,
                                       player_defensive_shots: 0, opponent_defensive_shots: 0, point_order: '2211')
    assert_equal 'opponent', match['winner']
  end

  test '9-ball rack races retain points, allow early nines, and cap regular balls' do
    login
    match = create_match(game_type: 'nine_ball', race_unit: 'racks', player_race_to: 1, opponent_race_to: 2)
    8.times { match = change(match, 'point', side: 'opponent', delta: 1) }
    change(match, 'point', side: 'player', delta: 1, expected: :unprocessable_entity)
    match = change(match, 'point', side: 'opponent', delta: -1)
    match = change(match, 'win', winner: 'player')
    assert match['finished']
    assert_equal 'player', match['winner']
    assert_equal({ 'player' => 2, 'opponent' => 7 }, match['points'])
    match = create_match(game_type: 'nine_ball', race_unit: 'points')
    match = change(match, 'win', winner: 'opponent')
    assert_equal '22', match['games'].last['point_order']
    match = change(match, 'change_players', player_name: 'Third player', opponent_name: 'Fourth player')
    assert_equal 'Me', match['games'].first['player_name']
    match = change(match, 'win', winner: 'player')
    match = change(match, 'finish')
    assert_nil match['winner']
  end

  test '8-ball rejects point scoring and game type cannot change after scoring' do
    login
    post @path, params: metadata(game_type: 'eight_ball', race_unit: 'points'), as: :json
    assert_response :unprocessable_entity
    match = create_match
    assert_equal 'eight_ball', match['game_type']
    change(match, 'point', side: 'player', delta: 1, expected: :unprocessable_entity)
    match = change(match, 'win', winner: 'player')
    change(match, 'edit_match', **metadata(game_type: 'nine_ball', race_unit: 'points'),
expected: :unprocessable_entity)
  end

  test 'scratches persist for both players and a terminal scratch is counted once through undo' do
    login
    match = create_match(track_scratches: true)
    assert match['track_scratches']
    match = change(match, 'count', counter: 'player_scratches', delta: 1)
    match = change(match, 'count', counter: 'opponent_scratches', delta: 1)
    get @path
    assert_equal match, response.parsed_body['matches'].first
    change(match, 'edit_match', **metadata(track_scratches: false), expected: :unprocessable_entity)
    change(match, 'change_players', player_name: 'New player', opponent_name: 'Other player',
                                    expected: :unprocessable_entity)
    match = change(match, 'win', winner: 'player', finish_reason: 'eight_scratch')
    game = match['games'].last
    assert_equal [1, 2, 'eight_scratch'], game.values_at('player_scratches', 'opponent_scratches', 'finish_reason')
    assert_equal [0, 0], match.values_at('player_scratches', 'opponent_scratches')
    match = change(match, 'undo')
    assert_equal [1, 1], match.values_at('player_scratches', 'opponent_scratches')
    match = change(match, 'win', winner: 'player', finish_reason: 'eight_scratch')
    assert_equal 2, match['games'].last['opponent_scratches']
    match = change(match, 'win', winner: 'opponent', finish_reason: 'eight_scratch')
    assert_equal 1, match['games'].last['player_scratches']
    %w[eight_made eight_wrong_pocket eight_early eight_on_break].each do |reason|
      match = change(match, 'win', winner: 'opponent', finish_reason: reason)
      assert_equal [0, 0, reason],
                   match['games'].last.values_at('player_scratches', 'opponent_scratches', 'finish_reason')
    end
  end

  test 'untracked scratch counts stay unknown and historical reasons and totals can be edited' do
    login
    match = create_match
    assert_not match['track_scratches']
    change(match, 'count', counter: 'player_scratches', delta: 1, expected: :unprocessable_entity)
    change(match, 'win', winner: 'player', finish_reason: 'invalid', expected: :unprocessable_entity)
    match = change(match, 'win', winner: 'opponent', finish_reason: 'eight_scratch')
    assert_equal [nil, nil, 'eight_scratch'],
                 match['games'].last.values_at('player_scratches', 'opponent_scratches', 'finish_reason')
    match = change(match, 'edit_match', **metadata(track_scratches: true))
    match = change(match, 'win', winner: 'player', finish_reason: 'eight_on_break')
    assert_equal [0, 0], match['games'].last.values_at('player_scratches', 'opponent_scratches')
    edit = { game_id: match['games'].first['id'], winner: 'opponent', innings: 0, player_defensive_shots: 0,
             opponent_defensive_shots: 0, finish_reason: 'eight_scratch' }
    change(match, 'edit_game', **edit, player_scratches: 0, opponent_scratches: 0, expected: :unprocessable_entity)
    change(match, 'edit_game', **edit, player_scratches: 1, opponent_scratches: nil, expected: :unprocessable_entity)
    match = change(match, 'edit_game', **edit, player_scratches: 1, opponent_scratches: 0)
    assert_equal 1, match['games'].first['player_scratches']
    match = change(match, 'edit_game', **edit, finish_reason: nil, player_scratches: nil, opponent_scratches: nil)
    assert_nil match['games'].first['finish_reason']
    assert_nil match['games'].first['player_scratches']
    match = change(match, 'edit_match', **metadata(track_scratches: false))
    assert_equal 0, match['games'].last['player_scratches']
  end

  test '9-ball supports scratches but not 8-ball finish reasons' do
    login
    match = create_match(game_type: 'nine_ball', race_unit: 'points', track_scratches: true)
    match = change(match, 'choose_breaker', breaker: 'opponent')
    match = change(match, 'count', counter: 'opponent_scratches', delta: 1)
    assert_equal 'player', match['current_shooter']
    change(match, 'win', winner: 'player', finish_reason: 'eight_on_break', expected: :unprocessable_entity)
    change(match, 'win', winner: 'player', finish_reason: 'eight_early', expected: :unprocessable_entity)
    match = change(match, 'win', winner: 'player')
    assert_equal [0, 1, nil], match['games'].last.values_at('player_scratches', 'opponent_scratches', 'finish_reason')
    assert_equal '11', match['games'].last['point_order']
  end

  test 'lag winner persists and the previous rack winner breaks in both disciplines' do
    login
    %w[eight_ball nine_ball].each do |type|
      match = create_match(game_type: type, race_unit: 'racks')
      assert match['can_choose_breaker']
      assert_nil match['breaker']
      change(match, 'choose_breaker', breaker: 'invalid', expected: :unprocessable_entity)
      match = change(match, 'choose_breaker', breaker: 'opponent')
      assert_equal 'opponent', match['breaker']
      get @path
      assert_equal(match, response.parsed_body['matches'].find { |item| item['id'] == match['id'] })
      match = change(match, 'count', counter: 'innings', delta: 1)
      assert_not match['can_choose_breaker']
      change(match, 'choose_breaker', breaker: 'player', expected: :unprocessable_entity)
      match = change(match, 'win', winner: 'player')
      assert_equal 'opponent', match['games'].last['breaker']
      assert_equal 'player', match['breaker']
      assert_not match['can_choose_breaker']
      change(match, 'choose_breaker', breaker: 'opponent', expected: :unprocessable_entity)
      match = change(match, 'win', winner: 'opponent')
      assert_equal 'player', match['games'].last['breaker']
      assert_equal 'opponent', match['breaker']
      match = change(match, 'undo')
      assert_equal 'player', match['breaker']
      match = change(match, 'win', winner: 'opponent')
      assert_equal 'player', match['games'].last['breaker']
    end
  end

  test 'rotation follows the winner across slots or requests a manual breaker' do
    login
    match = create_match(player_name: 'First player', opponent_name: 'Second player')
    match = change(match, 'choose_breaker', breaker: 'player')
    match = change(match, 'win', winner: 'player')
    match = change(match, 'change_players', player_name: 'Third player', opponent_name: 'First player')
    assert_equal 'opponent', match['breaker']
    assert_not match['can_choose_breaker']
    match = change(match, 'win', winner: 'opponent')
    assert_equal 'opponent', match['games'].last['breaker']
    match = change(match, 'change_players', player_name: 'Third player', opponent_name: 'Fourth player')
    assert_nil match['breaker']
    assert match['can_choose_breaker']
    match = change(match, 'choose_breaker', breaker: 'opponent')
    match = change(match, 'win', winner: 'player')
    assert_equal 'opponent', match['games'].last['breaker']
    assert_equal 'player', match['breaker']
    assert_equal(%w[player opponent opponent], match['games'].map { |game| game['breaker'] })
  end

  test 'editing winner updates the next breaker without rewriting history or an active rack' do
    login
    match = create_match
    match = change(match, 'choose_breaker', breaker: 'player')
    match = change(match, 'win', winner: 'opponent')
    edit = { game_id: match['games'].last['id'], winner: 'player', innings: 0, player_defensive_shots: 0,
             opponent_defensive_shots: 0 }
    match = change(match, 'edit_game', **edit)
    assert_equal 'player', match['breaker']
    assert_equal 'player', match['games'].first['breaker']
    match = change(match, 'count', counter: 'innings', delta: 1)
    match = change(match, 'edit_game', **edit, winner: 'opponent', breaker: 'opponent')
    assert_equal 'opponent', match['games'].first['breaker']
    assert_equal 'player', match['breaker']
    match = change(match, 'win', winner: 'opponent')
    assert_equal 'player', match['games'].last['breaker']
    assert_equal 'opponent', match['breaker']
    change(match, 'edit_game', **edit, breaker: 'invalid', expected: :unprocessable_entity)
  end

  test 'explicit start requires a breaker and locks even an empty rack' do
    login
    match = create_match
    raw_change(match, 'start_game', expected: :unprocessable_entity)
    raw_change(match, 'count', counter: 'innings', delta: 1, expected: :unprocessable_entity)
    raw_change(match, 'win', winner: 'player', expected: :unprocessable_entity)
    match = raw_change(match, 'choose_breaker', breaker: 'player')
    match = raw_change(match, 'start_game')
    assert match['game_started']
    assert_equal 'player', match['current_shooter']
    raw_change(match, 'change_players', player_name: 'Other', opponent_name: 'Another', expected: :unprocessable_entity)
    raw_change(match, 'start_game', expected: :unprocessable_entity)
    get @path
    assert_equal match, response.parsed_body['matches'].first
    match = raw_change(match, 'cancel_game')
    assert_not match['game_started']
    match = raw_change(match, 'start_game')
    match = raw_change(match, 'win', winner: 'player')
    assert_not match['game_started']
    assert_equal 'player', match['breaker']
    match = raw_change(match, 'undo')
    assert match['game_started']
  end

  test 'accidental early eight is a loss without adding a scratch and can be edited' do
    login
    match = create_match(track_scratches: true)
    match = change(match, 'win', winner: 'player', finish_reason: 'eight_early')
    game = match['games'].last
    assert_equal ['player', 'eight_early', 0, 0],
                 game.values_at('winner', 'finish_reason', 'player_scratches', 'opponent_scratches')
    match = change(match, 'win', winner: 'opponent', finish_reason: 'eight_made')
    game = match['games'].last
    match = change(match, 'edit_game', game_id: game['id'], winner: 'opponent', innings: 0, player_defensive_shots: 0,
                                       opponent_defensive_shots: 0, finish_reason: 'eight_early')
    assert_equal ['opponent', 'eight_early', 0, 0],
                 match['games'].last.values_at('winner', 'finish_reason', 'player_scratches', 'opponent_scratches')
    assert_equal({ 'player' => 1, 'opponent' => 1 }, match['scores'])
  end

  test 'regular scratches advance turns atomically and reject stale or wrong shooter counts' do
    login
    %w[eight_ball nine_ball].each do |type|
      match = create_match(game_type: type, race_unit: 'racks', track_scratches: true)
      match = change(match, 'choose_breaker', breaker: 'player')
      match = change(match, 'start_game')
      change(match, 'count', counter: 'opponent_scratches', delta: 1, expected: :unprocessable_entity)
      change(match, 'count', counter: 'opponent_defensive_shots', delta: 1, expected: :unprocessable_entity)
      previous = match
      match = change(match, 'count', counter: 'player_scratches', delta: 1)
      assert_equal [1, 0, true, 'opponent'],
                   match.values_at('player_scratches', 'innings', 'half_inning', 'current_shooter')
      change(previous, 'count', counter: 'player_scratches', delta: 1, expected: :conflict)
      match = change(match, 'count', counter: 'opponent_scratches', delta: 1)
      assert_equal [1, 1, false, 'player'],
                   match.values_at('opponent_scratches', 'innings', 'half_inning', 'current_shooter')
      match = change(match, 'count', counter: 'player_scratches', delta: -1)
      assert_equal [0, 1, 'player'], match.values_at('player_scratches', 'innings', 'current_shooter')
    end
  end

  test 'defenses advance turns atomically in both disciplines even without scratch tracking' do
    login
    %w[eight_ball nine_ball].each do |type|
      match = create_match(game_type: type, race_unit: 'racks', track_scratches: false)
      match = change(match, 'choose_breaker', breaker: 'player')
      match = change(match, 'start_game')
      change(match, 'count', counter: 'opponent_defensive_shots', delta: 1, expected: :unprocessable_entity)
      previous = match
      match = change(match, 'count', counter: 'player_defensive_shots', delta: 1)
      assert_equal [1, 0, true, 'opponent'],
                   match.values_at('player_defensive_shots', 'innings', 'half_inning', 'current_shooter')
      change(previous, 'count', counter: 'player_defensive_shots', delta: 1, expected: :conflict)
      change(match, 'count', counter: 'player_defensive_shots', delta: 1, expected: :unprocessable_entity)
      match = change(match, 'count', counter: 'opponent_defensive_shots', delta: 1)
      assert_equal [1, 1, false, 'player'],
                   match.values_at('opponent_defensive_shots', 'innings', 'half_inning', 'current_shooter')
      match = change(match, 'count', counter: 'player_defensive_shots', delta: -1)
      assert_equal [0, 1, false, 'player'],
                   match.values_at('player_defensive_shots', 'innings', 'half_inning', 'current_shooter')
    end
  end

  test 'classification defaults to practice and can be edited without changing scoring' do
    login
    match = create_match
    assert_equal 'practice', match['classification']
    match = change(match, 'win', winner: 'player')
    games = match['games']
    match = change(match, 'edit_match', **metadata(classification: 'competitive'))
    assert_equal 'competitive', match['classification']
    assert_equal games, match['games']
    match = change(match, 'edit_match', **metadata)
    assert_equal 'competitive', match['classification']
    change(match, 'edit_match', **metadata(classification: 'invalid'), expected: :unprocessable_entity)
    assert_equal 'competitive', Apa::PracticeMatch.find(match['id']).classification
    assert_equal 'competitive', create_match(classification: 'competitive')['classification']
    post @path, params: metadata(classification: 'invalid'), as: :json
    assert_response :unprocessable_entity
  end

  private

  def metadata(**overrides)
    { opponent_name: 'Example opponent', played_on: '2026-12-19', player_race_to: nil,
      opponent_race_to: nil }.merge(overrides)
  end

  def login
    post '/login', params: { email_address: @user.email_address, password: 'example-passphrase' },
                   headers: { 'REMOTE_ADDR' => "198.18.9.#{@test_number}" }
    assert_response :see_other
  end

  def create_match(**overrides)
    post @path, params: metadata(**overrides), as: :json
    assert_response :created
    response.parsed_body.fetch('match')
  end

  def change(match, action, expected: :success, **data)
    if %w[count point win
          end_turn].include?(action) && !match['game_started'] && !match['finished'] && expected == :success
      match = raw_change(match, 'choose_breaker', breaker: 'player') unless match['breaker']
      match = raw_change(match, 'start_game')
    end
    raw_change(match, action, expected: expected, **data)
  end

  def raw_change(match, action, expected: :success, **data)
    patch "#{@path}/#{match['id']}", params: data.merge(action: action, revision: match['revision']), as: :json
    assert_response expected
    response.parsed_body['match']
  end
end
