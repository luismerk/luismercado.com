require 'test_helper'

class Apa::HistorySyncScopeTest < ActiveSupport::TestCase
  test 'prioritizes current team players and excludes stale teams and duplicate aliases' do
    teams = [
      { 'in_latest_sync' => false, 'players' => [{ 'alias_external_id' => '99' }] },
      { 'in_latest_sync' => true, 'players' => [{ 'alias_external_id' => '1' }],
        'opponent_rosters' => { '2' => { 'players' => [{ 'alias_external_id' => '1' }, { 'alias_external_id' => '2' }, {}] } } }
    ]
    assert_equal(%w[1], Apa::HistorySyncScope.teammates(teams).map { |p| p[:alias_external_id] })
    assert_equal(%w[1 2], Apa::HistorySyncScope.players(teams).map { |p| p[:alias_external_id] })
  end
end
