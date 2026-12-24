require "test_helper"

class Apa::HistoryRecordsTest < ActiveSupport::TestCase
  test "historical tables are separate from practice and snapshot tables" do
    [Apa::HistorySession, Apa::HistoryPlayer, Apa::HistoryTeam, Apa::HistoryMembership,
      Apa::HistoryTeamMatch, Apa::HistoryPlayerMatch, Apa::HistoryGame].each do |model|
      assert model.table_exists?
      assert model.connection.indexes(model.table_name).any?(&:unique)
    end
  end

  test "invalid rack numbers and sides are rejected" do
    game = Apa::HistoryGame.new(number: 0, winner_side: "unknown")
    assert_not game.valid?
    assert game.errors[:number].present?
    assert game.errors[:winner_side].present?
  end

  test "unknown rack details are not defaulted to zero" do
    game = Apa::HistoryGame.new(number: 1)
    assert_nil game.innings
    assert_nil game.home_defenses
    assert_nil game.winner_side
  end

  test "historical skill levels and match positions are validated" do
    match = Apa::HistoryPlayerMatch.new(position: 6, home_skill_level: 8, away_skill_level: 1)
    assert_not match.valid?
    assert match.errors[:position].present?
    assert match.errors[:home_skill_level].present?
    assert match.errors[:away_skill_level].present?
  end
  test "historical points must agree with winner and legal score pairs" do
    match = Apa::HistoryPlayerMatch.new(home_points: 3, away_points: 1, winner_side: "home")
    assert_not match.valid?
    assert_includes match.errors[:base], "Points must form a legal APA score consistent with the winner"
    match.assign_attributes(home_points: 0, away_points: 2, winner_side: "away")
    match.valid?
    assert_not_includes match.errors[:base], "Points must form a legal APA score consistent with the winner"
  end
end
