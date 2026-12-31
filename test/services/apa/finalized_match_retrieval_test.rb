require 'test_helper'

class Apa::FinalizedMatchRetrievalTest < ActiveSupport::TestCase
  test 'requests past matches despite missing scored flag and deduplicates shared schedules' do
    calls = []
    connection = Apa::TemporaryConnection.new(transport: lambda { |request|
      calls << JSON.parse(request.body).first
      [200, JSON.generate([{ data: { match: { id: 50, type: 'EIGHT', isFinalized: true, isScored: true,
                                              home: { id: 1 }, away: { id: 2 },
                                              results: [{ homeAway: 'HOME', scores: [] }, { homeAway: 'AWAY', scores: [] }] } } }])]
    })
    match = { external_id: '50', status: nil, scored: false, starts_at: 2.days.ago.iso8601,
              home: { external_id: '1' }, away: { external_id: '2' } }
    results = connection.fetch_finalized_match_scores(token: 'test-token',
                                                      schedules: {
                                                        '1' => [match,
                                                                match.merge(
                                                                  external_id: '51', status: 'UNPLAYED', scored: false, starts_at: 2.days.from_now.iso8601
                                                                )], '2' => [match]
                                                      })
    assert_equal 1, calls.size
    assert_equal 'CaptainMatchScores', calls.first.fetch('operationName')
    assert_equal({ 'id' => 50 }, calls.first.fetch('variables'))
    assert_equal({ scores: [], status: 'complete' }, results.fetch('50'))
  end

  test 'does not request matches after the time budget is exhausted' do
    connection = Apa::TemporaryConnection.new(transport: ->(_) { flunk 'Unexpected request' })
    match = { external_id: '50', status: 'COMPLETED', scored: true,
              home: { external_id: '1' }, away: { external_id: '2' } }
    assert_equal({}, connection.fetch_finalized_match_scores(token: 'test-token',
                                                             schedules: { '1' => [match] }, time_budget: 0))
  end
end
