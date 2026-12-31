require 'test_helper'

class ApaLineupsTest < ActiveSupport::TestCase
  Player = Struct.new(:id, :skill_level)

  def plan(*levels)
    Apa::Lineups::Planner.new(players: levels.each_with_index.map do |level, index|
      Player.new(index + 1, level)
    end).combinations
  end

  test 'includes a full lineup at the exact skill cap' do
    assert_equal [{ player_ids: [1, 2, 3, 4, 5], total_skill: 23, remaining_skill: 0, seniors: 2 }],
                 plan(7, 6, 4, 3, 3)
  end

  test 'rejects combinations over the cap or with three senior players' do
    assert_empty plan(7, 6, 4, 4, 3)
    assert_empty plan(6, 6, 6, 2, 2)
  end

  test 'enumerates distinct combinations and uses provisional skill for unrated players' do
    results = plan(3, 3, 3, 3, 3, 3, nil, 3)
    assert_equal 56, results.size
    assert_equal(results.map { |row| row[:player_ids] }.uniq, results.map { |row| row[:player_ids] })
    assert(results.all? { |row| row[:player_ids].size == 5 })
    assert(results.all? { |row| row[:total_skill] == 15 && row[:remaining_skill] == 8 })
  end

  test 'short and invalid rosters cannot produce full lineups' do
    assert_empty plan
    assert_equal 1, plan(3, 3, 3, 3, nil).size
    assert_empty plan(7, 6, 5, 3, nil)
    assert_empty plan(3, 3, 3, 3, 1)
    assert_raises(ArgumentError) { plan(*Array.new(9, 3)) }
  end
end
