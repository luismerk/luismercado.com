require "test_helper"

class Apa::HistoryCompletenessTest < ActiveSupport::TestCase
  test "classifies stored matches without assuming past unscored matches were played" do
    now = Time.current
    match = Apa::HistoryTeamMatch.new(starts_at: now + 1.day)
    classify = ->(positions = []) { Apa::HistoryCompleteness.classify(match, positions, now: now) }
    assert_equal :future, classify.call
    match.starts_at = now - 1.day
    assert_equal :past_unscored, classify.call
    match.scores_failure = "no_valid_scores"
    assert_equal :failed, classify.call
    match.assign_attributes(scores_failure: nil, home_points: 0, away_points: 0)
    assert_equal :awaiting_import, classify.call
    match.scores_imported_at = now
    assert_equal :partial, classify.call([1, 3])
    assert_equal :complete, classify.call([1, 2, 3, 4, 5])
  end
end
