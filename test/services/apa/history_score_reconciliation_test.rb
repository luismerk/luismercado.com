require "test_helper"

class Apa::HistoryScoreReconciliationTest < ActiveSupport::TestCase
  test "classifies differences without inferring their cause" do
    classify = Apa::HistoryScoreReconciliation.method(:classify)
    assert_equal :matching, classify.call([8, 6], [8, 6])
    assert_equal :missing_team_score, classify.call([nil, 6], [8, 6])
    assert_equal :team_exceeds, classify.call([8, 6], [5, 6])
    assert_equal :individual_exceeds, classify.call([8, 6], [9, 6])
    assert_equal :mixed_difference, classify.call([8, 6], [9, 5])
    assert_equal :matching, classify.call([0, 0], [0, 0])
  end
  test "allows independent two point bonuses and feasible missing positions" do
    classify = Apa::HistoryScoreReconciliation.method(:bonus_classify)
    assert_equal :exact, classify.call([8, 6], [8, 6], 0)
    assert_equal :bonus_consistent, classify.call([10, 8], [8, 6], 0)
    assert_equal :bonus_consistent, classify.call([8, 8], [8, 6], 0)
    assert_equal :unresolved, classify.call([9, 6], [8, 6], 0)
    assert_equal :partial_plausible, classify.call([10, 7], [6, 6], 1)
    assert_equal :partial_plausible, classify.call([6, 6], [6, 6], 1)
    assert_equal :unresolved, classify.call([12, 6], [6, 6], 1)
    assert_equal :unresolved, classify.call([5, 6], [6, 6], 1)
    assert_equal :missing_team_score, classify.call([nil, 6], [6, 6], 1)
  end
end
