require 'test_helper'

class ApaTemporaryRosterTest < ActiveSupport::TestCase
  setup do
    @old_connection = ENV.fetch('APA_TEMPORARY_CONNECTION_ENABLED', nil)
    @old_roster = ENV.fetch('APA_TEMPORARY_ROSTER_ENABLED', nil)
    ENV['APA_TEMPORARY_CONNECTION_ENABLED'] = 'true'
    ENV['APA_TEMPORARY_ROSTER_ENABLED'] = 'true'
    @calls = []
  end

  teardown do
    ENV['APA_TEMPORARY_CONNECTION_ENABLED'] = @old_connection
    ENV['APA_TEMPORARY_ROSTER_ENABLED'] = @old_roster
  end

  def team(id = 12, format = 'EIGHT')
    { id: id, name: 'Example Team', division: { type: format } }
  end

  def viewer(teams = [team, team(99, 'NINE')])
    JSON.generate([{ data: { viewer: { __typename: 'Member', teams: teams } } }])
  end

  def roster(overrides = {})
    JSON.generate([{ data: { team: team.merge(roster: [
                                                { displayName: 'Player A', skillLevel: 3,
                                                  memberNumber: 'private-member', extra: 'private-extra' },
                                                { displayName: 'Player B', skillLevel: nil }
                                              ]).merge(overrides) } }])
  end

  def service(*responses)
    Apa::TemporaryConnection.new(transport: lambda { |request|
      assert_equal 'synthetic-token', request['Authorization']
      assert_nil request['Origin']
      assert_nil request['Referer']
      @calls << JSON.parse(request.body).sole
      flunk 'Unexpected outbound call' if responses.empty?
      responses.shift
    })
  end

  test 'feature is disabled by default and disabling team lookup also disables roster' do
    ENV.delete('APA_TEMPORARY_ROSTER_ENABLED')
    assert_not Apa::TemporaryConnection.roster_enabled?
    assert_raises(Apa::TemporaryConnection::Disabled) { service.fetch_roster(token: 'synthetic-token', team_id: '12') }
    ENV['APA_TEMPORARY_ROSTER_ENABLED'] = 'true'
    ENV['APA_TEMPORARY_CONNECTION_ENABLED'] = 'false'
    assert_raises(Apa::TemporaryConnection::Disabled) { service.fetch_roster(token: 'synthetic-token', team_id: '12') }
    assert_empty @calls
  end

  test 'checks membership before a fixed roster request and projects only name and skill level' do
    snapshot = service([200, viewer], [200, roster]).fetch_roster(token: 'synthetic-token', team_id: '12').to_h
    assert_equal({ source: 'apa_temporary', format: '8-ball', team_name: 'Example Team',
                   players: [{ name: 'Player A', skill_level: 3 }, { name: 'Player B', skill_level: nil }] }, snapshot)
    assert_equal(%w[CaptainOwnTeams CaptainOwnTeamRoster], @calls.map { |call| call['operationName'] })
    assert_equal Apa::TemporaryConnection::QUERY, @calls.first['query']
    assert_not @calls.first.key?('variables')
    assert_equal Apa::TemporaryConnection::ROSTER_QUERY, @calls.last['query']
    assert_equal({ 'id' => 12 }, @calls.last['variables'])
    assert_not_includes @calls.last['query'], 'memberNumber'
    assert_not_includes @calls.last['query'], 'matches'
    assert_not_includes snapshot.to_json, 'private'
  end

  test 'invalid IDs cause no upstream request' do
    [nil, '', '-1', '0', '012', '2147483648', '12) { id', 12].each do |id|
      assert_raises(Apa::TemporaryConnection::ForbiddenTeam) { service.fetch_roster(token: 'synthetic-token', team_id: id) }
    end
    assert_empty @calls
  end

  test 'unowned or non-8-ball teams never trigger a roster query' do
    %w[13 99].each do |id|
      @calls.clear
      assert_raises(Apa::TemporaryConnection::ForbiddenTeam) do
        service([200, viewer]).fetch_roster(token: 'synthetic-token', team_id: id)
      end
      assert_equal(['CaptainOwnTeams'], @calls.map { |call| call['operationName'] })
    end
  end

  test 'rejected viewer lookup does not retry or fetch roster' do
    assert_raises(Apa::TemporaryConnection::RejectedToken) do
      service([403, 'private-error']).fetch_roster(token: 'synthetic-token', team_id: '12')
    end
    assert_equal 1, @calls.size
  end

  test 'live roster displays ordinary players alongside incomplete or non-draft values' do
    long_name = 'P' * 100
    response = roster(name: 'T' * 100, roster: [
                        { displayName: 'Player A', skillLevel: 3 },
                        { displayName: long_name, skillLevel: ' 4 ' },
                        { displayName: 'Player C', skillLevel: 1 },
                        { displayName: 'Player D', skillLevel: 8 },
                        { displayName: 'Player E', skillLevel: 0 },
                        { displayName: 'Player F' },
                        { skillLevel: 5 },
                        { displayName: "Bad\nName", skillLevel: { private: 'not returned' } }
                      ])

    result = service([200, viewer], [200, response]).fetch_roster(token: 'synthetic-token', team_id: '12').to_h

    assert_equal 'T' * 100, result[:team_name]
    assert_equal [
      { name: 'Player A', skill_level: 3 },
      { name: long_name, skill_level: 4 },
      { name: 'Player C', skill_level: 1 },
      { name: 'Player D', skill_level: 8 },
      { name: 'Player E', skill_level: nil },
      { name: 'Player F', skill_level: nil },
      { name: 'Name unavailable', skill_level: 5 },
      { name: 'Name unavailable', skill_level: nil }
    ], result[:players]
    assert_not_includes result.to_json, 'not returned'
    assert_equal 2, @calls.size
  end

  test 'live roster falls back to the validated viewer team name' do
    result = service([200, viewer], [200, roster(name: nil)]).fetch_roster(token: 'synthetic-token', team_id: '12').to_h
    assert_equal 'Example Team', result[:team_name]
  end

  test 'unrecognized skill level values remain unknown without coercion' do
    rows = ['3abc', '3.0', 3.5, true, 10, -1, nil, []].map do |value|
      { displayName: 'Player', skillLevel: value }
    end
    result = service([200, viewer], [200, roster(roster: rows)]).fetch_roster(token: 'synthetic-token',
                                                                              team_id: '12').to_h
    assert_equal(Array.new(8), result[:players].map { |player| player[:skill_level] })
  end

  test 'rejects mismatched team, unsupported format and bad roster structure without leaking fields' do
    [{ id: 13 }, { division: { type: 'NINE' } }, { roster: [] },
     { roster: Array.new(9) { { displayName: 'private-name', skillLevel: 3 } } },
     { roster: ['private-name'] }].each do |change|
      @calls.clear
      error = assert_raises(Apa::TemporaryConnection::UnexpectedResponse) do
        service([200, viewer], [200, roster(change)]).fetch_roster(token: 'synthetic-token', team_id: '12')
      end
      assert_not_includes error.message, 'private-name'
      assert_equal 2, @calls.size
    end
  end
end
