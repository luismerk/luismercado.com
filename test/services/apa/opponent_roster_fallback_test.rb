require 'test_helper'

class ApaOpponentRosterFallbackTest < ActiveSupport::TestCase
  def schedules
    { '12' => (21..25).map do |id|
      { starts_at: (id - 20).days.from_now.iso8601, home: { external_id: '12', name: 'Home' },
        away: { external_id: id.to_s, name: "Opponent #{id}" } }
    end }
  end

  test 'opponent roster sync falls back to roster only and bounds requests to four opponents' do
    requests = []
    service = Apa::TemporaryConnection.new(transport: lambda { |request|
      operation = JSON.parse(request.body).sole
      id = operation.fetch('variables').fetch('id')
      name = operation.fetch('operationName')
      requests << [id, name]
      if id == 22
        [429, '']
      elsif id == 23
        [403, '']
      elsif id == 24
        [503, '']
      elsif name == 'CaptainOwnTeamRosterStatistics'
        [200, JSON.generate(errors: [{ message: 'unsupported statistics' }])]
      else
        [200,
         JSON.generate(data: { team: { id: id, name: "Opponent #{id}", division: { type: 'EIGHT' },
                                       roster: [{ id: 101, displayName: 'Player', skillLevel: 3 }] } })]
      end
    })
    result = service.fetch_next_opponent_rosters(token: 'synthetic', schedules: schedules)
    assert_equal %w[21 22 23 24], result.keys
    assert_equal 'roster_only', result.fetch('21').fetch(:sync_status)
    assert_equal [{ name: 'Player', skill_level: 3, external_id: '101' }], result.fetch('21').fetch(:players)
    assert_equal({ sync_status: 'rate_limited' }, result.fetch('22'))
    assert_equal({ sync_status: 'access_rejected' }, result.fetch('23'))
    assert_equal({ sync_status: 'unavailable' }, result.fetch('24'))
    assert_equal [21, 21, 21, 22, 23, 24], requests.map(&:first)
  end

  test 'opponent roster statistics are retained when supported and unsupported rosters are reported' do
    service = Apa::TemporaryConnection.new(transport: lambda { |request|
      id = JSON.parse(request.body).sole.fetch('variables').fetch('id')
      if id == 21
        [200,
         JSON.generate(data: { team: { id: id, name: 'Opponent', division: { type: 'EIGHT' },
                                       roster: [{ id: 101, displayName: 'Player', skillLevel: 4, matchesPlayed: 7, matchesWon: 5 }] } })]
      else
        [200, JSON.generate(errors: [{ message: 'unsupported' }])]
      end
    })
    result = service.fetch_next_opponent_rosters(token: 'synthetic',
                                                 schedules: { '12' => schedules.fetch('12').first(2) })
    assert_equal 'complete', result.fetch('21').fetch(:sync_status)
    assert_equal [7, 5], result.fetch('21').fetch(:player_statistics).sole.values_at(:matches_played, :matches_won)
    assert_equal({ sync_status: 'unsupported_response' }, result.fetch('22'))
  end

  test 'opponent candidates prioritize missing rosters and exclude completed fixtures and byes' do
    fixtures = schedules.fetch('12')
    fixtures[1] = fixtures[1].merge(status: 'COMPLETED')
    fixtures[2] = fixtures[2].merge(away: { external_id: '23', name: 'Bye' })
    fixtures[3] = fixtures[3].merge(scored: true)
    retained = { '21' => { 'players' => [{ 'name' => 'Player' }], 'attempted_at' => Time.current.iso8601 } }
    assert_equal(%w[25 21], Apa::TemporaryConnection.scheduled_opponent_candidates({ '12' => fixtures }, retained: retained).map do |row|
      row[:external_id]
    end)
  end
end
