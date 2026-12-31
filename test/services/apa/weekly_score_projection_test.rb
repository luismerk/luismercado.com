require 'test_helper'

class Apa::WeeklyScoreProjectionTest < ActiveSupport::TestCase
  test 'projects unique completed non-forfeit eight-ball results' do
    row = { '__typename' => 'WeeklyScore', 'id' => 10, 'skillLevel' => 3, 'points' => 2, 'forfeited' => false,
            'opponent' => { 'skillLevel' => 5, 'points' => 1, 'forfeited' => false, 'player' => { 'id' => 20 } },
            'match' => { 'id' => 30 } }
    player = { 'id' => 1,
               'scores' => [row, row, row.merge('id' => 11, 'forfeited' => true),
                            row.merge('id' => 12, 'points' => 0)] }
    scores = Apa::WeeklyScoreProjection.call(player, player_id: '1')
    assert_equal 1, scores.size
    assert_equal 5, scores.first.fetch(:opponent_skill_level)
    assert_equal true, scores.first.fetch(:won)
    two_zero = row.merge('points' => 2, 'opponent' => row.fetch('opponent').merge('points' => 0))
    assert_equal true,
                 Apa::WeeklyScoreProjection.call(player.merge('scores' => [two_zero]), player_id: '1').first.fetch(:won)
    assert_raises(Apa::TemporaryConnection::UnexpectedResponse) { Apa::WeeklyScoreProjection.call(player, player_id: '2') }
  end
  def weekly_score(id: 10, points: 2, opponent_points: 1)
    {
      '__typename' => 'WeeklyScore', 'id' => id, 'skillLevel' => 3,
      'points' => points, 'forfeited' => false,
      'opponent' => { 'skillLevel' => 5, 'points' => opponent_points, 'forfeited' => false,
                      'player' => { 'id' => 20, 'ignored' => 'extra' } },
      'match' => { 'id' => id + 20, 'ignored' => 'extra' },
      'ignored' => 'extra'
    }
  end

  def project_weekly(rows, player_id: '1')
    Apa::WeeklyScoreProjection.call({ 'id' => 1, 'scores' => rows }, player_id: player_id)
  end

  test 'projects every legal joint point result with correct winner and only supported fields' do
    pairs = [[3, 0], [2, 0], [2, 1], [0, 3], [0, 2], [1, 2]]
    rows = pairs.each_with_index.map do |(points, opponent_points), index|
      weekly_score(id: 10 + index, points: points, opponent_points: opponent_points)
    end
    expected = pairs.each_with_index.map do |(points, opponent_points), index|
      { external_id: (10 + index).to_s, match_external_id: (30 + index).to_s, opponent_external_id: '20',
        skill_level: 3, opponent_skill_level: 5, points: points, opponent_points: opponent_points,
        won: points > opponent_points }
    end

    assert_equal expected, project_weekly(rows)
  end

  test 'rejects every unsupported integer point combination even if each value is in range' do
    legal = [[3, 0], [2, 0], [2, 1], [0, 3], [0, 2], [1, 2]]
    unsupported = (0..3).to_a.product((0..3).to_a) - legal
    unsupported.each do |points, opponent_points|
      assert_empty project_weekly([weekly_score(points: points, opponent_points: opponent_points)]),
                   "Unexpected accepted point pair: #{points}-#{opponent_points}"
    end
  end

  test 'invalid individual rows are skipped without discarding valid observations' do
    row = weekly_score
    opponent = row.fetch('opponent')
    invalid_rows = [
      nil, 'not a score', row.merge('__typename' => 'OtherScore'),
      row.merge('id' => '01'), row.merge('id' => 0),
      row.merge('match' => {}), row.merge('match' => nil),
      row.merge('opponent' => nil), row.merge('opponent' => opponent.merge('player' => {})),
      row.merge('opponent' => opponent.merge('player' => { 'id' => 'invalid' })),
      row.merge('skillLevel' => 1), row.merge('skillLevel' => '3'),
      row.merge('opponent' => opponent.merge('skillLevel' => 8)),
      row.except('forfeited'), row.merge('forfeited' => true),
      row.merge('opponent' => opponent.merge('forfeited' => true)),
      row.merge('opponent' => opponent.except('forfeited')),
      row.merge('points' => '2'), row.merge('points' => -1),
      row.merge('opponent' => opponent.merge('points' => 4))
    ]
    valid = weekly_score(id: 99, points: 0, opponent_points: 3)
    expected = project_weekly([valid])
    assert_equal 1, expected.length
    invalid_rows.each do |invalid|
      assert_equal expected, project_weekly([invalid, valid]), "Invalid observation was accepted: #{invalid.inspect}"
    end
  end

  test 'deduplicates normalized score identities without letting invalid earlier rows hide valid ones' do
    row = weekly_score
    invalid = row.merge('forfeited' => true)
    duplicate = row.merge('id' => '10')
    distinct = weekly_score(id: 11, points: 1, opponent_points: 2)

    expected = project_weekly([row, distinct])
    assert_equal(%w[10 11], expected.map { |result| result.fetch(:external_id) })
    assert_equal expected, project_weekly([invalid, row, duplicate, distinct])
  end

  test 'rejects malformed player responses and enforces the 200 row budget' do
    invalid_players = [nil, [], {}, { 'id' => 2, 'scores' => [] },
                       { 'id' => 1, 'scores' => nil }, { 'id' => 1, 'scores' => {} }]
    invalid_players.each do |player|
      error = assert_raises(Apa::TemporaryConnection::UnexpectedResponse) do
        Apa::WeeklyScoreProjection.call(player, player_id: '1')
      end
      assert_equal 'Invalid APA player scores.', error.message
    end

    assert_empty project_weekly([])
    rows = 200.times.map { |index| weekly_score(id: 100 + index) }
    assert_equal 200, project_weekly(rows).length
    assert_raises(Apa::TemporaryConnection::UnexpectedResponse) do
      project_weekly(rows + [weekly_score(id: 300)])
    end
  end
end
