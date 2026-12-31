require 'test_helper'

class ApaHistoryTransportTest < ActiveSupport::TestCase
  def client(operation, data, variables = nil)
    Apa::TemporaryConnection.new(transport: lambda { |request|
      payload = JSON.parse(request.body).sole
      assert_equal operation, payload.fetch('operationName')
      assert_equal variables, payload['variables']
      assert_equal 'synthetic', request['Authorization']
      [200, JSON.generate(data: data)]
    })
  end

  test 'historical league and division queries retain only verified eight ball divisions for the requested session' do
    leagues = client('CaptainHistoryLeagues',
                     { viewer: { leagues: [{ id: 12, slug: 'league' }] } }).fetch_history_leagues(token: 'synthetic')
    assert_equal [{ id: 12, slug: 'league' }], leagues
    divisions = [
      { id: 21, type: 'EIGHT', isMine: true, session: { id: 30 } },
      { id: 22, type: 'NINE', isMine: true, session: { id: 30 } },
      { id: 23, type: 'EIGHT', isMine: false, session: { id: 30 } },
      { id: 24, type: 'EIGHT', isMine: true, session: { id: 31 } }
    ]
    service = client('leagueDivisions', { league: { id: 12, divisions: divisions } },
                     { 'slug' => 'league', 'session' => 30 })
    assert_equal [21], service.fetch_history_divisions(token: 'synthetic', league: leagues.sole, session_id: '30')
    wrong = client('leagueDivisions', { league: { id: 13, divisions: divisions } },
                   { 'slug' => 'league', 'session' => 30 })
    assert_raises(Apa::TemporaryConnection::UnexpectedResponse) { wrong.fetch_history_divisions(token: 'synthetic', league: leagues.sole, session_id: '30') }
  end

  test 'division teams exclude byes and roster verifies team identity and format' do
    service = client('divsionStandings',
                     { division: { id: 21, teams: [{ id: 41, name: 'Team', isBye: false }, { id: 42, name: 'Bye', isBye: true }] } }, { 'id' => 21 })
    assert_equal [{ id: 41, name: 'Team' }], service.fetch_history_division_teams(token: 'synthetic', division_id: 21)
    team = { id: 41, division: { type: 'EIGHT' }, roster: [{ id: 51, alias: { id: 61 }, displayName: 'Player' }] }
    assert_equal [{ id: '51', alias_id: '61', name: 'Player' }],
                 client('CaptainOwnTeamRoster', { team: team }, { 'id' => 41 }).fetch_history_roster(
                   token: 'synthetic', team_id: 41
                 )
    [team.merge(id: 42), team.merge(division: { type: 'NINE' }),
     team.merge(roster: [{ id: 51, displayName: '' }])].each do |bad|
      assert_raises(Apa::TemporaryConnection::UnexpectedResponse) { client('CaptainOwnTeamRoster', { team: bad }, { 'id' => 41 }).fetch_history_roster(token: 'synthetic', team_id: 41) }
    end
  end

  test 'alias projections reject mismatched identity and discard invalid or duplicate records' do
    session = { id: 30, name: 'Fall', year: 2026 }
    service = client('CaptainAliasSessions',
                     { alias: { id: 61, sessions: [session, session, session.merge(id: 'bad'), session.merge(year: '2026')] } }, { 'id' => 61 })
    assert_equal [{ external_id: '30', name: 'Fall', year: 2026 }],
                 service.fetch_alias_sessions(token: 'synthetic', alias_id: 61)
    member = { id: 51, team: { id: 41, name: 'Team' } }
    service = client('CaptainAliasMemberships',
                     { alias: { id: 61, players: [member, member, { id: 52, team: nil }] } }, { 'id' => 61, 'session' => 30 })
    assert_equal [{ player_external_id: '51', team_external_id: '41', team_name: 'Team' }],
                 service.fetch_alias_memberships(token: 'synthetic', alias_id: 61, session_id: 30)
    assert_raises(Apa::TemporaryConnection::UnexpectedResponse) { client('CaptainAliasSessions', { alias: { id: 62, sessions: [] } }, { 'id' => 61 }).fetch_alias_sessions(token: 'synthetic', alias_id: 61) }
  end

  test 'invalid historical IDs never reach the transport' do
    service = Apa::TemporaryConnection.new(transport: ->(*) { flunk 'Unexpected request' })
    [nil, 0, -1, 'bad', '2147483648'].each do |id|
      assert_raises(Apa::TemporaryConnection::UnexpectedResponse) { service.fetch_history_roster(token: 'synthetic', team_id: id) }
    end
  end

  test 'historical schedule requires the requested team and an array of matches' do
    assert_equal [],
                 client('CaptainOwnTeamSchedule', { team: { id: 41, matches: [] } }, { 'id' => 41 }).fetch_historical_team_schedule(
                   token: 'synthetic', team_id: 41
                 )
    [{ id: 42, matches: [] }, { id: 41, matches: nil }].each do |team|
      assert_raises(Apa::TemporaryConnection::UnexpectedResponse) { client('CaptainOwnTeamSchedule', { team: team }, { 'id' => 41 }).fetch_historical_team_schedule(token: 'synthetic', team_id: 41) }
    end
  end
end
