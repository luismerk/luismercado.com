require 'test_helper'

class ApaScoreSyncTransportTest < ActiveSupport::TestCase
  test 'weekly score sync deduplicates roster IDs and stops after throttling' do
    requested = []
    service = Apa::TemporaryConnection.new(transport: lambda { |request|
      operation = JSON.parse(request.body).sole
      assert_equal 'CaptainPlayerScores', operation.fetch('operationName')
      id = operation.fetch('variables').fetch('id')
      requested << id
      if id == 12
        [429, '']
      else
        [200, JSON.generate(data: { player: { id: id, scores: [] } })]
      end
    })
    rosters = [{ players: %w[11 11 bad 2147483648 12 13].map { |id| { external_id: id } } }]
    assert_equal({ '11' => { scores: [], status: 'complete' }, '12' => { status: 'rate_limited' } },
                 service.fetch_weekly_scores(token: 'synthetic', rosters: rosters))
    assert_equal [11, 12], requested
    assert_equal({}, service.fetch_weekly_scores(token: 'synthetic', rosters: rosters, time_budget: 0))
  end

  test 'match score sync falls back from unsupported alias expansion and stops on expired authorization' do
    requested = []
    home = { id: 101, alias: { id: 201 } }
    away = { id: 102, alias: { id: 202 } }
    score = { matchPositionNumber: 1, skillLevel: 3, matchForfeited: false, incompleteMatch: false,
              doublesMatch: false }
    match = { id: 42, type: 'EIGHT', isFinalized: true, isScored: true,
              home: { id: 12 }, away: { id: 13 },
              results: [
                { homeAway: 'HOME',
                  scores: [score.merge(id: 301, player: home, winLoss: 'W', eightBallWins: 2,
                                       eightBallMatchPointsEarned: 3)] },
                { homeAway: 'AWAY',
                  scores: [score.merge(id: 302, player: away, winLoss: 'L', eightBallWins: 0,
                                       eightBallMatchPointsEarned: 0)] }
              ] }
    service = Apa::TemporaryConnection.new(transport: lambda { |request|
      operation = JSON.parse(request.body).sole
      id = operation.fetch('variables').fetch('id')
      requested << [id, operation.fetch('query')]
      if id == 43
        [200, JSON.generate(errors: [{ extensions: { code: 'TOKEN_EXPIRED' } }])]
      elsif operation.fetch('query') == Apa::TemporaryConnection::MATCH_IDENTITIES_QUERY
        [200, JSON.generate(errors: [{ message: 'unsupported' }])]
      else
        [200, JSON.generate(data: { match: match })]
      end
    })
    fixture = { scored: true, home: { external_id: '12' }, away: { external_id: '13' } }
    schedules = { '12' => %w[42 42 bad 43 44].map do |id|
      fixture.merge(external_id: id)
    end, '99' => [fixture.merge(external_id: '45')] }
    result = service.fetch_finalized_match_scores(token: 'synthetic', schedules: schedules)
    assert_equal %w[42 43], result.keys
    assert_equal 'complete', result.fetch('42').fetch(:status)
    assert_equal 2, result.fetch('42').fetch(:scores).size
    assert_equal({ status: 'token_expired' }, result.fetch('43'))
    assert_equal [42, 42, 43], requested.map(&:first)
    assert_equal Apa::TemporaryConnection::MATCH_SCORES_QUERY, requested[1].last
    assert_equal({}, service.fetch_finalized_match_scores(token: 'synthetic', schedules: schedules, time_budget: 0))
  end

  test 'match aliases exclude conflicting and malformed identities' do
    match = {
      'home' => { 'roster' => [{ 'id' => 1, 'alias' => { 'id' => 11 } }, { 'id' => 2, 'alias' => { 'id' => 22 } },
                               { 'id' => 3 }] }, 'away' => { 'roster' => [{ 'id' => 1, 'alias' => { 'id' => 12 } }, { 'id' => 2, 'alias' => { 'id' => 22 } }] }
    }
    assert_equal({ '2' => '22' }, Apa::TemporaryConnection.match_player_aliases(match))
  end
end
