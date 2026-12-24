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
end
