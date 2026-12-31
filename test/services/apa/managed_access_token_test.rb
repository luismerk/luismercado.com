require 'test_helper'

class ApaManagedAccessTokenTest < ActiveSupport::TestCase
  Connection = Apa::TemporaryConnection

  setup do
    @now = Time.utc(2026, 12, 30, 12)
    @manager = Apa::ManagedAccessToken.new(refresh_token: -> { 'synthetic-refresh' }, clock: -> { @now })
    @calls = []
    @tokens = [jwt(@now.to_i + 3600), jwt(@now.to_i + 7200), jwt(@now.to_i + 10_800)]
    @status = 200
    @refresh_status = 200
    @client = Connection.new(token_manager: @manager, transport: method(:transport))
  end

  def jwt(expiry)
    "synthetic.#{Base64.urlsafe_encode64(JSON.generate(exp: expiry), padding: false)}.signature"
  end

  def transport(request)
    operation = JSON.parse(request.body).sole
    @calls << [operation.fetch('operationName'), request['Authorization']]
    if operation.fetch('operationName') == 'GenerateAccessTokenMutation'
      assert_nil request['Authorization']
      assert_nil request['Cookie']
      assert_equal '/graphql', request.path
      assert_equal Connection::ACCESS_TOKEN_MUTATION, operation.fetch('query')
      assert_equal({ 'refreshToken' => 'synthetic-refresh' }, operation.fetch('variables'))
      return [@refresh_status, JSON.generate([{ data: { generateAccessToken: { accessToken: @tokens.shift } } }])]
    end
    if @graphql_expired
      @graphql_expired = false
      return [200, JSON.generate(errors: [{ extensions: { code: 'TOKEN_EXPIRED' }, message: 'private' }])]
    end
    status = @status
    @status = 200 unless @always_fail
    [status, JSON.generate(data: { viewer: { __typename: 'Member', teams: [] } })]
  end

  test 'reuses access token and renews ahead of expiry' do
    first = @tokens.first
    second = @tokens[1]
    2.times { assert_empty @client.fetch_teams(token: nil) }
    @now += 3540
    assert_empty @client.fetch_teams(token: nil)
    assert_equal [
      ['GenerateAccessTokenMutation', nil], ['CaptainOwnTeams', first], ['CaptainOwnTeams', first],
      ['GenerateAccessTokenMutation', nil], ['CaptainOwnTeams', second]
    ], @calls
    assert_not_includes @manager.inspect, second
  end

  test 'refreshes once on authentication rejection and retries the original query' do
    @status = 401
    assert_empty @client.fetch_teams(token: nil)
    assert_equal %w[GenerateAccessTokenMutation CaptainOwnTeams GenerateAccessTokenMutation CaptainOwnTeams],
                 @calls.map(&:first)
  end

  test 'GraphQL expiry refreshes the token, including one without an exp claim' do
    @tokens[0] = 'synthetic-opaque'
    @graphql_expired = true
    assert_empty @client.fetch_teams(token: nil)
    assert_equal %w[GenerateAccessTokenMutation CaptainOwnTeams GenerateAccessTokenMutation CaptainOwnTeams],
                 @calls.map(&:first)
  end

  test 'rejects an already expired generated access token before sending a data query' do
    @tokens[0] = jwt(@now.to_i - 1)
    assert_raises(Connection::ExpiredToken) { @client.fetch_teams(token: nil) }
    assert_equal [['GenerateAccessTokenMutation', nil]], @calls
  end

  test 'second authentication rejection stops and manual authorization remains available' do
    @status = 401
    @always_fail = true
    assert_raises(Connection::RejectedToken) { @client.fetch_teams(token: nil) }
    assert_equal 4, @calls.size
    assert_raises(Connection::RejectedToken) { @client.fetch_teams(token: nil) }
    assert_equal 4, @calls.size
    @status = 200
    assert_empty @client.fetch_teams(token: 'synthetic-manual')
    assert_equal %w[CaptainOwnTeams synthetic-manual], @calls.last
  end

  test 'does not refresh on rate limit or forbidden data request' do
    @status = 429
    assert_raises(Connection::Throttled) { @client.fetch_teams(token: nil) }
    @status = 403
    assert_raises(Connection::RejectedToken) { @client.fetch_teams(token: nil) }
    assert_equal(1, @calls.count { |operation, _| operation == 'GenerateAccessTokenMutation' })
  end

  test 'failed refresh is sanitized and not repeated during cooldown' do
    @refresh_status = 429
    2.times do
      error = assert_raises(Connection::Throttled) { @client.fetch_teams(token: nil) }
      assert_not_includes error.message, 'synthetic-refresh'
    end
    assert_equal 1, @calls.size
  end

  test 'missing refresh credential makes no request' do
    manager = Apa::ManagedAccessToken.new(refresh_token: -> {})
    assert_raises(Connection::Disabled) { manager.authorization(client: @client) }
    assert_empty @calls
  end

  test 'concurrent callers share one refresh and one replacement for a rejected token' do
    first = @tokens.first
    second = @tokens[1]
    assert_equal [first] * 5, 5.times.map { Thread.new { @manager.authorization(client: @client) } }.map(&:value)
    assert_equal [second] * 5, 5.times.map {
      Thread.new {
        @manager.authorization(client: @client, rejected: first)
      }
    }.map(&:value)
    assert_equal 2, @calls.size
  end

  test 'invalid refresh response does not expose returned contents' do
    client = Connection.new(transport: lambda { |_|
      [200, JSON.generate(data: { generateAccessToken: { accessToken: 'invalid secret' } })]
    })
    error = assert_raises(Connection::UnexpectedResponse) { client.generate_access_token(refresh_token: 'synthetic-refresh') }
    assert_not_includes error.message, 'invalid secret'
  end
end
