require 'test_helper'

class Apa::WeeklyScoreConnectionTest < ActiveSupport::TestCase
  test 'requests unique roster IDs and isolates missing data' do
    requested = []
    connection = Apa::TemporaryConnection.new(transport: lambda { |request|
      operation = JSON.parse(request.body).first
      id = operation.fetch('variables').fetch('id')
      requested << id
      [200, JSON.generate({ data: id == 1 ? { player: { id: 1, scores: [] } } : nil })]
    })
    result = connection.fetch_weekly_scores(token: 'test-token', rosters: [
                                              { players: [{ external_id: '1' }, { external_id: '2' }, { external_id: '1' }, { external_id: 'invalid' }] }
                                            ])
    assert_equal [1, 2], requested
    assert_equal({ scores: [], status: 'complete' }, result.fetch('1'))
    assert_equal 'unsupported_response', result.fetch('2').fetch(:status)
  end
  test 'preserves completed results and stops on rate limit or expired token' do
    [
      [429, '', 'rate_limited'],
      [200, JSON.generate({ errors: [{ extensions: { code: 'TOKEN_EXPIRED' } }] }), 'token_expired']
    ].each do |status, body, expected|
      requested = []
      connection = Apa::TemporaryConnection.new(transport: lambda { |request|
        id = JSON.parse(request.body).first.fetch('variables').fetch('id')
        requested << id
        id == 1 ? [200, JSON.generate({ data: { player: { id: 1, scores: [] } } })] : [status, body]
      })
      result = connection.fetch_weekly_scores(token: 'test-token', rosters: [
                                                { players: [1, 2, 3].map { |id| { external_id: id.to_s } } }
                                              ])
      assert_equal [1, 2], requested
      assert_equal({ scores: [], status: 'complete' }, result.fetch('1'))
      assert_equal expected, result.fetch('2').fetch(:status)
      assert_not result.key?('3')
    end
  end
  test 'exhausted score budget makes no upstream requests' do
    connection = Apa::TemporaryConnection.new(transport: ->(_request) { flunk 'Unexpected request' })
    assert_equal({}, connection.fetch_weekly_scores(token: 'test-token', rosters: [
                                                      { players: [{ external_id: '1' }] }
                                                    ], time_budget: 0))
  end

  test 'score budget timeout preserves completed results' do
    requested = []
    connection = Apa::TemporaryConnection.new(transport: lambda { |request|
      id = JSON.parse(request.body).first.fetch('variables').fetch('id')
      requested << id
      sleep 2 if id == 2
      [200, JSON.generate({ data: { player: { id: id, scores: [] } } })]
    })
    result = connection.fetch_weekly_scores(token: 'test-token', rosters: [
                                              { players: [1, 2, 3].map { |id| { external_id: id.to_s } } }
                                            ], time_budget: 0.5)
    assert_equal [1, 2], requested
    assert_equal({ scores: [], status: 'complete' }, result.fetch('1'))
    assert_equal 'unavailable', result.fetch('2').fetch(:status)
    assert_not result.key?('3')
  end
end
