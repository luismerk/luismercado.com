require 'test_helper'

class PracticeTurnDurationTest < ActiveSupport::TestCase
  setup do
    user = Apa::User.create!(email_address: 'turn-timing@example.com', password: 'test-password-123',
                             role: 'practice_only')
    @match = user.practice_matches.create!(player_name: 'Me', opponent_name: 'Rival', played_on: Date.current,
                                           track_scratches: true)
    travel_to Time.utc(2026, 12, 28, 12)
    score('choose_breaker', 'breaker' => 'player')
    score('start_game')
  end

  teardown do
    travel_back
  end

  test 'normal defense scratch and winning turns persist with correct side and index' do
    travel 12.seconds
    score('end_turn', 'side' => 'player')
    assert_equal [12.0], @match.turn_durations.pluck('seconds')
    travel 8.seconds
    score('count', 'counter' => 'opponent_defensive_shots', 'delta' => 1)
    travel 5.seconds
    score('count', 'counter' => 'player_scratches', 'delta' => 1)
    travel 20.seconds
    score('win', 'winner' => 'opponent', 'finish_reason' => 'eight_made')
    turns = @match.practice_games.last.reload.turn_durations
    assert_equal [12.0, 8.0, 5.0, 20.0], turns.pluck('seconds')
    assert_equal %w[player opponent player opponent], turns.pluck('side')
    assert_equal %w[end_turn defense scratch eight_made], turns.pluck('reason')
    assert_equal [0, 1, 2, 3], turns.pluck('index')
    assert_empty @match.turn_durations
    assert_nil @match.current_turn_started_at
  end

  test 'undo turn removes the previous duration and restarts timing' do
    travel 10.seconds
    score('end_turn', 'side' => 'player')
    travel 4.seconds
    score('undo_turn')
    assert_empty @match.turn_durations
    assert_equal Time.current, @match.current_turn_started_at
    travel 7.seconds
    score('end_turn', 'side' => 'player')
    assert_equal [7.0], @match.turn_durations.pluck('seconds')
    assert_equal [0], @match.turn_durations.pluck('index')
  end

  test 'undo completed game restores prior turns without duplicating final duration' do
    travel 9.seconds
    score('end_turn', 'side' => 'player')
    travel 11.seconds
    score('win', 'winner' => 'opponent', 'finish_reason' => 'eight_made')
    score('undo')
    assert_empty @match.practice_games
    assert_equal [9.0], @match.turn_durations.pluck('seconds')
    assert_equal Time.current, @match.current_turn_started_at
    travel 6.seconds
    score('win', 'winner' => 'opponent', 'finish_reason' => 'eight_made')
    assert_equal [9.0, 6.0], @match.practice_games.last.reload.turn_durations.pluck('seconds')
  end

  test 'canceling an empty game clears the timer' do
    travel 3.seconds
    score('cancel_game')
    assert_nil @match.current_turn_started_at
    assert_empty @match.turn_durations
    score('start_game')
    travel 4.seconds
    score('win', 'winner' => 'player', 'finish_reason' => 'eight_made')
    assert_equal [4.0], @match.practice_games.last.reload.turn_durations.pluck('seconds')
  end

  private

  def score(action, data = {})
    Apa::PracticeScoring.new(@match).apply!(data.merge('action' => action, 'revision' => @match.revision))
    @match.reload
  end
end
