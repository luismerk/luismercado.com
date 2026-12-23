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
end
