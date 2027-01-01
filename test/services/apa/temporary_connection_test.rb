require 'test_helper'

class ApaTemporaryConnectionTest < ActiveSupport::TestCase
  test 'opponent candidates skip explicit byes but retain unknown names' do
    now = Time.current
    own = { external_id: '12', name: 'Own' }
    matches = [
      { home: own, away: { external_id: '13', name: ' BYE ' } },
      { home: { external_id: '12', name: 'Bye' }, away: { external_id: '14', name: 'Other' } },
      { home: own, away: { external_id: '15', name: nil } }
    ].map { |match| match.merge(starts_at: (now + 1.day).iso8601) }

    assert_equal ['15'], Apa::TemporaryConnection.scheduled_opponent_candidates({ '12' => matches }, now: now).pluck(:external_id)
  end

  def response(teams = [{ 'id' => 12, 'name' => 'Example Team', 'division' => { 'type' => 'EIGHT' } }])
    JSON.generate([{ data: { viewer: { __typename: 'Member', teams: teams } } }])
  end

  def client(status:, body:, &block)
    Apa::TemporaryConnection.new(transport: lambda { |request|
      block&.call(request)
      [status, body]
    })
  end

  test 'fixed read-only query, preserved bearer header, and minimal response' do
    payload = [{ 'id' => 12, 'name' => 'Example Team', 'division' => { 'type' => 'EIGHT' },
                 'extra' => 'ignore', 'roster' => ['ignore'] }]
    service = client(status: 200, body: response(payload)) do |request|
      assert_equal '/graphql', request.path
      assert_equal 'POST', request.method
      assert_equal 'Bearer synthetic.test-token', request['Authorization']
      assert_nil request['Origin']
      assert_nil request['Referer']
      assert_nil request['Apollographql-Client-Name']
      operation = JSON.parse(request.body).sole
      assert_equal 'CaptainOwnTeams', operation.fetch('operationName')
      assert_equal Apa::TemporaryConnection::QUERY, operation.fetch('query')
      assert_not operation.key?('variables')
      assert_not_includes operation.fetch('query'), 'roster'
      assert_not_includes operation.fetch('query'), 'mutation'
    end

    assert_equal [{ external_id: '12', name: 'Example Team', format: 'EIGHT' }],
                 service.fetch_teams(token: 'Bearer synthetic.test-token')
  end

  test 'forwards raw and explicitly prefixed authorization values unchanged' do
    ['synthetic.test-token', 'Bearer synthetic.test-token', 'bearer synthetic.test-token'].each do |value|
      service = client(status: 200, body: response) do |request|
        assert_equal value, request['Authorization']
      end
      assert_equal 1, service.fetch_teams(token: value).size
    end
  end

  test 'distinguishes absent and non-member viewers without leaking data' do
    absent = JSON.generate(data: { viewer: nil })
    error = assert_raises(Apa::TemporaryConnection::UnexpectedResponse) do
      client(status: 200, body: absent).fetch_teams(token: 'synthetic')
    end
    assert_equal 'APA returned no viewer account for this authorization value.', error.message

    guest = JSON.generate(data: { viewer: { __typename: 'private-type', id: 'private-id' } })
    error = assert_raises(Apa::TemporaryConnection::UnexpectedResponse) do
      client(status: 200, body: guest).fetch_teams(token: 'synthetic')
    end
    assert_equal 'APA returned a viewer, but it was not a Member account.', error.message
  end

  test 'accepts explicit empty own-team list and single envelope' do
    body = JSON.generate(data: { viewer: { __typename: 'Member', teams: [] } })
    assert_equal [], client(status: 200, body: body).fetch_teams(token: 'synthetic')
  end

  test 'invalid tokens never make a request' do
    service = Apa::TemporaryConnection.new(transport: ->(*) { flunk 'Unexpected outbound request' })
    [nil, '', 'Bearer ', 'Bearer', ' bearer synthetic', 'synthetic ', 'Basic synthetic', "synthetic\u212A",
     'not valid', "hello\r\nworld", 'x' * 8193, 5].each do |token|
      assert_raises(Apa::TemporaryConnection::InvalidToken) { service.fetch_teams(token: token) }
    end
  end

  test 'rejects unauthorized or throttled credentials without leaking provider text' do
    [401, 403, 429, 302, 500].each do |status|
      type = case status
             when 401, 403 then Apa::TemporaryConnection::RejectedToken
             when 429 then Apa::TemporaryConnection::Throttled
             else Apa::TemporaryConnection::Unavailable
             end
      error = assert_raises(type) { client(status: status, body: 'synthetic-secret').fetch_teams(token: 'synthetic') }
      assert_not_includes error.message, 'synthetic-secret'
    end
  end

  test 'rejects malformed, partial, non-member and oversized responses' do
    ['{', '[]', JSON.generate(data: { viewer: { __typename: 'Guest' } }),
     JSON.generate(errors: [{ message: 'private' }], data: {}),
     response([{ 'id' => 12, 'name' => nil }]),
     'x' * (Apa::TemporaryConnection::MAX_RESPONSE_BYTES + 1)].each do |body|
      assert_raises(Apa::TemporaryConnection::UnexpectedResponse) do
        client(status: 200, body: body).fetch_teams(token: 'synthetic')
      end
    end
  end

  test 'sanitizes network errors and GraphQL authentication errors' do
    service = Apa::TemporaryConnection.new(transport: ->(*) { raise Net::ReadTimeout, 'private-token' })
    error = assert_raises(Apa::TemporaryConnection::Unavailable) { service.fetch_teams(token: 'synthetic') }
    assert_not_includes error.message, 'private-token'
    body = JSON.generate(errors: [{ message: 'private', extensions: { code: 'UNAUTHENTICATED' } }])
    assert_raises(Apa::TemporaryConnection::RejectedToken) do
      client(status: 200, body: body).fetch_teams(token: 'synthetic')
    end
  end
  test 'recognizes APA GraphQL TOKEN_EXPIRED without exposing provider details' do
    body = JSON.generate([{ errors: [{ message: 'private-provider-message', extensions: { code: 'TOKEN_EXPIRED' } }],
                            data: nil }])
    error = assert_raises(Apa::TemporaryConnection::ExpiredToken) do
      client(status: 200, body: body).fetch_teams(token: 'synthetic')
    end
    assert_kind_of Apa::TemporaryConnection::RejectedToken, error
    assert_equal 'APA reports that the authorization credential has expired.', error.message
    assert_not_includes error.message, 'private-provider-message'
  end

  test 'historical scores resolve former players directly from score identities' do
    home = { id: 101, displayName: 'Former Player', alias: { id: 201 } }
    away = { id: 102, displayName: 'Opponent', alias: { id: 202 } }
    score = { matchPositionNumber: 1, skillLevel: 3, matchForfeited: false,
              incompleteMatch: false, doublesMatch: false }
    match = { id: 42, type: 'EIGHT', isFinalized: true, isScored: true,
              home: { id: 12, roster: [] }, away: { id: 13, roster: [away] },
              results: [
                { homeAway: 'HOME',
                  scores: [score.merge(id: 301, player: home, winLoss: 'W', eightBallWins: 2,
                                       eightBallMatchPointsEarned: 3)] },
                { homeAway: 'AWAY',
                  scores: [score.merge(id: 302, player: away, winLoss: 'L', eightBallWins: 0,
                                       eightBallMatchPointsEarned: 0)] }
              ] }
    service = client(status: 200, body: JSON.generate(data: { match: match }))
    result = service.fetch_historical_match(token: 'synthetic', match_id: '42', home_team_id: '12', away_team_id: '13')
    assert_equal 2, result.fetch(:scores).size
    assert_equal [{ external_id: '101', alias_external_id: '201', name: 'Former Player' }],
                 result.fetch(:rosters).fetch('home')
    assert_equal 1, result.fetch(:rosters).fetch('away').size
  end

  test 'historical match deferral requires verified match and team identity' do
    match = { id: 42, type: 'EIGHT', isFinalized: false, isScored: false,
              home: { id: 12 }, away: { id: 13 } }
    service = client(status: 200, body: JSON.generate(data: { match: match }))
    assert_equal({ deferred: true },
                 service.fetch_historical_match(token: 'synthetic', match_id: '42', home_team_id: '12',
                                                away_team_id: '13'))
    assert_raises(Apa::TemporaryConnection::UnexpectedResponse) do
      service.fetch_historical_match(token: 'synthetic', match_id: '42', home_team_id: '12', away_team_id: '14')
    end
    malformed = match.merge(isFinalized: nil, isScored: nil)
    assert_raises(Apa::TemporaryConnection::UnexpectedResponse) do
      client(status: 200, body: JSON.generate(data: { match: malformed })).fetch_historical_match(token: 'synthetic',
                                                                                                  match_id: '42', home_team_id: '12', away_team_id: '13')
    end
  end
end
