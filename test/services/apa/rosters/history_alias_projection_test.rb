require 'test_helper'

class Apa::Rosters::HistoryAliasProjectionTest < ActiveSupport::TestCase
  test 'stable alias survives session-specific roster identifier changes' do
    players = [123, 456].map do |id|
      Apa::Rosters::LiveSnapshot.new(source: 'apa_temporary', team_name: 'Team',
                                     fallback_team_name: 'Team', rows: [{ 'id' => id, 'displayName' => 'Player',
                                                                          'skillLevel' => 4, 'alias' => { 'id' => 789 } }]).to_h[:players].first
    end
    assert_equal(%w[123 456], players.map { |player| player[:external_id] })
    assert_equal(%w[789 789], players.map { |player| player[:alias_external_id] })
  end

  test 'missing or malformed aliases are not inferred from roster identifiers' do
    rows = [{ 'id' => 123, 'alias' => nil }, { 'id' => 456, 'alias' => { 'id' => 'invalid' } }]
    players = Apa::Rosters::LiveSnapshot.new(source: 'apa_temporary', team_name: 'Team',
                                             fallback_team_name: 'Team', rows: rows).to_h[:players]
    assert(players.none? { |player| player.key?(:alias_external_id) })
  end
end
