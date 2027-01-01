require 'test_helper'

class Apa::MatchScoreProjectionTest < ActiveSupport::TestCase
  def score(id, player, position, won, points)
    { 'id' => id, 'player' => { 'id' => player }, 'matchPositionNumber' => position,
      'skillLevel' => 4, 'eightBallWins' => won ? 4 : 2, 'winLoss' => won ? 'W' : 'L',
      'eightBallMatchPointsEarned' => points, 'matchForfeited' => false,
      'incompleteMatch' => false, 'doublesMatch' => false }
  end

  test 'pairs by position rather than array order and excludes incomplete games' do
    home = [score(11, 101, 1, true, 2), score(12, 102, 2, false, 1), score(13, 103, 3, true, 2)]
    away = [score(22, 202, 2, true, 2), score(21, 201, 1, false, 0), score(23, 203, 3, false, 1)]
    away.last['incompleteMatch'] = true
    match = { 'id' => 50, 'type' => 'EIGHT', 'isFinalized' => true, 'isScored' => true,
              'home' => { 'id' => 1 }, 'away' => { 'id' => 2 },
              'results' => [{ 'homeAway' => 'AWAY', 'scores' => away }, { 'homeAway' => 'HOME', 'scores' => home }] }
    rows = Apa::MatchScoreProjection.call(match, match_id: '50', team_id: '1')
    assert_equal 4, rows.size
    assert_equal '201', rows.first.fetch(:opponent_external_id)
    assert_equal 0, rows.first.fetch(:opponent_points)
    assert_equal true, rows.first.fetch(:won)
    assert_equal '202', rows.third.fetch(:opponent_external_id)
    assert_raises(Apa::TemporaryConnection::UnexpectedResponse) do
      Apa::MatchScoreProjection.call(match, match_id: '50', team_id: '3')
    end
  end
  test 'rejects illegal joint scores and scores inconsistent with winner' do
    [[3, 1], [1, 0], [0, 2], [2, 2]].each do |winner_points, loser_points|
      match = { 'id' => 50, 'type' => 'EIGHT', 'isFinalized' => true, 'isScored' => true,
                'home' => { 'id' => 1 }, 'away' => { 'id' => 2 },
                'results' => [{ 'homeAway' => 'HOME', 'scores' => [score(11, 101, 1, true, winner_points)] },
                              { 'homeAway' => 'AWAY', 'scores' => [score(21, 201, 1, false, loser_points)] }] }
      assert_empty Apa::MatchScoreProjection.call(match, match_id: '50', team_id: '1')
    end
  end
  def finalized_match(home, away)
    { 'id' => 50, 'type' => 'EIGHT', 'isFinalized' => true, 'isScored' => true,
      'home' => { 'id' => 1 }, 'away' => { 'id' => 2 },
      'results' => [{ 'homeAway' => 'HOME', 'scores' => home },
                    { 'homeAway' => 'AWAY', 'scores' => away }] }
  end

  def project(match, match_id: '50', team_id: '1')
    Apa::MatchScoreProjection.call(match, match_id: match_id, team_id: team_id)
  end

  test 'all legal point outcomes preserve reciprocal player identities, racks, skills and winner' do
    [[3, 0], [2, 0], [2, 1]].each do |winner_points, loser_points|
      [true, false].each do |home_wins|
        home_racks = if home_wins
                       2
                     else
                       (winner_points == 3 ? 0 : 1)
                     end
        away_racks = if home_wins
                       winner_points == 3 ? 0 : 2
                     else
                       4
                     end
        home = score(11, 101, 1, home_wins, home_wins ? winner_points : loser_points).merge('skillLevel' => 3,
                                                                                            'eightBallWins' => home_racks)
        away = score(21, 201, 1, !home_wins, home_wins ? loser_points : winner_points).merge('skillLevel' => 5,
                                                                                             'eightBallWins' => away_racks)
        match = finalized_match([home], [away])

        expected = [
          { external_id: '11', match_external_id: '50', player_external_id: '101', opponent_external_id: '201',
            skill_level: 3, opponent_skill_level: 5, points: home.fetch('eightBallMatchPointsEarned'),
            opponent_points: away.fetch('eightBallMatchPointsEarned'), racks_won: home_racks, opponent_racks_won: away_racks,
            won: home_wins, match_position: 1 },
          { external_id: '21', match_external_id: '50', player_external_id: '201', opponent_external_id: '101',
            skill_level: 5, opponent_skill_level: 3, points: away.fetch('eightBallMatchPointsEarned'),
            opponent_points: home.fetch('eightBallMatchPointsEarned'), racks_won: away_racks, opponent_racks_won: home_racks,
            won: !home_wins, match_position: 1 }
        ]

        assert_equal expected, project(match)
        assert_equal expected, project(match, team_id: '2')
      end
    end
  end

  test 'duplicate, unmatched and out of range positions cannot contaminate a valid position' do
    home = [score(11, 101, 1, true, 2), score(12, 102, 2, true, 2),
            score(13, 103, 2, true, 2), score(14, 104, 3, true, 2),
            score(16, 106, 6, true, 2)]
    away = [score(21, 201, 1, false, 1), score(22, 202, 2, false, 1),
            score(26, 206, 6, false, 1)]

    rows = project(finalized_match(home, away))
    assert_equal(%w[11 21], rows.map { |row| row.fetch(:external_id) })
    assert_equal([1, 1], rows.map { |row| row.fetch(:match_position) })
  end

  test 'invalid individual score pairs are skipped while complete valid pairs survive' do
    home = score(11, 101, 1, true, 2)
    away = score(21, 201, 1, false, 1)
    valid_home = score(12, 102, 2, true, 3)
    valid_away = score(22, 202, 2, false, 0)
    invalid_away_rows = [
      away.merge('matchForfeited' => true),
      away.merge('incompleteMatch' => true),
      away.merge('doublesMatch' => true),
      away.except('matchForfeited'),
      away.merge('skillLevel' => 1),
      away.merge('skillLevel' => '4'),
      away.merge('eightBallWins' => -1),
      away.merge('eightBallMatchPointsEarned' => '1'),
      away.merge('winLoss' => 'W'),
      away.merge('id' => '11'),
      away.merge('player' => { 'id' => '101' }),
      away.merge('player' => { 'id' => 0 }),
      away.merge('player' => nil)
    ]
    invalid_away_rows.each do |invalid|
      rows = project(finalized_match([home, valid_home], [invalid, valid_away]))
      assert_equal %w[12 22], rows.map { |row| row.fetch(:external_id) }, invalid.inspect
    end
  end

  test 'match must be verified, finalized, scored and eight-ball' do
    match = finalized_match([], [])
    [
      nil, match.merge('id' => 51), match.merge('type' => 'NINE'),
      match.merge('isFinalized' => false), match.merge('isScored' => false),
      match.merge('isScored' => nil),
      match.merge('home' => { 'id' => 3 }, 'away' => { 'id' => 4 })
    ].each do |invalid|
      error = assert_raises(Apa::TemporaryConnection::UnexpectedResponse) { project(invalid) }
      assert_equal 'Invalid finalized APA match.', error.message
    end
  end

  test 'rejects malformed result sides and invalid score collections' do
    match = finalized_match([], [])
    valid_side = { 'homeAway' => 'HOME', 'scores' => [] }
    [nil, [], [valid_side], [valid_side, valid_side], [valid_side, nil]].each do |results|
      error = assert_raises(Apa::TemporaryConnection::UnexpectedResponse) do
        project(match.merge('results' => results))
      end
      assert_equal 'Invalid APA match results.', error.message
    end

    [nil, {}, [nil], Array.new(11) { score(11, 101, 1, true, 2) }].each do |scores|
      error = assert_raises(Apa::TemporaryConnection::UnexpectedResponse) do
        project(finalized_match(scores, []))
      end
      assert_equal 'Invalid APA match scores.', error.message
    end
    assert_empty project(match)
  end

  test 'empty score diagnostics distinguish explicit exclusions from ambiguous results' do
    row = score(11, 101, 1, true, 3)
    cases = [
      [[], 'Missing historical scoresheet.'],
      [[row.merge('matchForfeited' => true)], 'Historical scores contain only forfeits.'],
      [[row.merge('incompleteMatch' => true)], 'Historical scores contain only incomplete or doubles matches.'],
      [[row.merge('doublesMatch' => true)], 'Historical scores contain only incomplete or doubles matches.'],
      [[row], 'Historical scores have no paired positions.']
    ]
    cases.each do |rows, reason|
      match = finalized_match(rows, [])
      assert_empty project(match)
      assert_equal reason, Apa::MatchScoreProjection.empty_score_reason(match)
    end
  end

  test 'paired score diagnostics preserve strict prediction eligibility' do
    home = score(11, 101, 1, true, 2)
    away = score(21, 201, 1, false, 1)
    cases = [
      [away.merge('matchForfeited' => true), 'contain excluded play'],
      [away.merge('player' => nil), 'have invalid identities'],
      [away.merge('skillLevel' => 1), 'have invalid skills'],
      [away.except('matchForfeited'), 'have invalid play flags'],
      [away.merge('winLoss' => 'W'), 'have invalid winners'],
      [away.merge('eightBallWins' => -1), 'have invalid racks'],
      [away.merge('eightBallMatchPointsEarned' => 2), 'have invalid points']
    ]
    cases.each do |invalid, reason|
      match = finalized_match([home], [invalid])
      assert_empty project(match)
      assert_equal "Historical paired scores #{reason}.", Apa::MatchScoreProjection.empty_score_reason(match)
    end
  end

  test 'preserves unrated players on either side of completed matches' do
    [[0, 3], [3, 0], [0, 0]].each do |home_skill, away_skill|
      [true, false].each do |home_wins|
        home = score(11, 101, 1, home_wins, home_wins ? 3 : 0).merge('skillLevel' => home_skill)
        away = score(21, 201, 1, !home_wins, home_wins ? 0 : 3).merge('skillLevel' => away_skill)
        rows = project(finalized_match([home], [away]))
        assert_equal([home_skill, away_skill], rows.map { |row| row.fetch(:skill_level) })
        assert_equal([home_wins, !home_wins], rows.map { |row| row.fetch(:won) })
      end
    end
  end
end
