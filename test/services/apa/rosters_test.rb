require 'test_helper'

class ApaRostersTest < ActiveSupport::TestCase
  def input
    { 'team_name' => '  Example Team  ', 'players' => [
      { 'name' => ' Player A ', 'skill_level' => 3 },
      { 'name' => 'Player B', 'skill_level' => nil }
    ] }
  end

  def fetch_roster(data = input)
    Apa::Rosters::ManualProvider.new(data).fetch_roster.to_h
  end

  test 'returns an internal normalized snapshot with explicit source and unknown skill level' do
    assert_equal({
                   source: 'manual', format: '8-ball', team_name: 'Example Team',
                   players: [{ name: 'Player A', skill_level: 3 }, { name: 'Player B', skill_level: nil }]
                 }, fetch_roster)
  end

  test 'allows a partial draft and up to eight players, including namesakes' do
    [1, 8].each do |count|
      data = input.merge('players' => Array.new(count) { { 'name' => 'Player', 'skill_level' => 7 } })
      assert_equal count, fetch_roster(data)[:players].size
    end
  end

  test 'rejects malformed structures and unexpected data fields' do
    [nil, [], 'roster', {}, input.merge('source' => 'apa'), input.merge('players' => [nil]),
     input.merge('players' => [{ 'name' => 'P', 'skill_level' => 2, 'member_id' => 'not accepted' }]),
     input.merge('players' => []), input.merge('players' => Array.new(9, input['players'].first))].each do |data|
      assert_raises(Apa::Rosters::Snapshot::Invalid) { fetch_roster(data) }
    end
  end

  test 'rejects invalid names and skill levels without echoing input' do
    ['', '  ', 'x' * 81, "bad\nname", nil, 42].each do |name|
      assert_raises(Apa::Rosters::Snapshot::Invalid) { fetch_roster(input.merge('team_name' => name)) }
    end
    [1, 8, '3', 3.5, true, {}].each do |skill|
      data = input.merge('players' => [{ 'name' => 'Player', 'skill_level' => skill }])
      assert_raises(Apa::Rosters::Snapshot::Invalid) { fetch_roster(data) }
    end
  end
  test 'pasted roster normalizes spreadsheet rows and optional skill level' do
    pasted = { 'team_name' => ' Example Team ', 'pasted_rows' => " Player A \t3\r\nPlayer B\t\r\n\r\nPlayer C" }
    roster = Apa::Rosters::PastedProvider.new(pasted).fetch_roster.to_h
    assert_equal 'manual', roster[:source]
    assert_equal 'Example Team', roster[:team_name]
    assert_equal [
      { name: 'Player A', skill_level: 3 },
      { name: 'Player B', skill_level: nil },
      { name: 'Player C', skill_level: nil }
    ], roster[:players]
  end

  test 'pasted roster rejects invalid row counts, excess columns and private details' do
    ['', "P\t1", "P\t8", "P\t3.5", "P\t3\textra", "\t3", ("P\n" * 9), 'x' * 4097, "P\tprivate-value"].each do |rows|
      data = { 'team_name' => 'Team', 'pasted_rows' => rows }
      error = assert_raises(Apa::Rosters::Snapshot::Invalid) { Apa::Rosters::PastedProvider.new(data).fetch_roster }
      assert_not_includes error.message, 'private-value'
    end
    assert_raises(Apa::Rosters::Snapshot::Invalid) do
      Apa::Rosters::PastedProvider.new({ 'team_name' => 'Team', 'pasted_rows' => 'P', 'member_id' => 1 }).fetch_roster
    end
  end
end
