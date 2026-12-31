require 'test_helper'

class Apa::HistoryOwnedDivisionsTest < ActiveSupport::TestCase
  test 'keeps official league and session identity for each returned division' do
    connection = Object.new
    def connection.fetch_history_leagues(token:)
      [{ id: 10, slug: 'Philadelphia' }, { id: 20, slug: 'Other' }]
    end

    def connection.fetch_history_divisions(token:, league:, session_id:)
      league[:id] == 10 ? [123] : []
    end
    result = Apa::HistoryOwnedDivisions.new(owner: nil, connection: connection).call(token: 'test', session_id: '139')
    assert_equal [{ league_external_id: '10', league_slug: 'Philadelphia', session_external_id: '139', division_external_id: '123' }],
                 result
  end
end
