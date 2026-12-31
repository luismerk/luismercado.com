require 'test_helper'

class Apa::HistoryIntegrityTest < ActiveSupport::TestCase
  test 'audit detects invalid legacy scores without saving records' do
    row = Apa::HistoryPlayerMatch.new(home_points: 3, away_points: 1, winner_side: 'home', home_skill_level: 4,
                                      away_skill_level: 3, position: 1)
    assert_includes Apa::HistoryIntegrity.problems(row, owner_id: 1), :invalid_scores
    row.away_points = 0
    assert_not_includes Apa::HistoryIntegrity.problems(row, owner_id: 1), :invalid_scores
    row.home_skill_level = 0
    assert_not_includes Apa::HistoryIntegrity.problems(row, owner_id: 1), :invalid_skills
    row.away_skill_level = 1
    assert_includes Apa::HistoryIntegrity.problems(row, owner_id: 1), :invalid_skills
    assert row.new_record?
  end
end
