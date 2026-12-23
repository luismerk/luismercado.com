require "test_helper"

class Apa::WeeklyScoreProjectionTest < ActiveSupport::TestCase
  test "projects unique completed non-forfeit eight-ball results" do
    row = { "__typename" => "WeeklyScore", "id" => 10, "skillLevel" => 3, "points" => 2, "forfeited" => false,
      "opponent" => { "skillLevel" => 5, "points" => 1, "forfeited" => false, "player" => { "id" => 20 } },
      "match" => { "id" => 30 } }
    player = { "id" => 1, "scores" => [row, row, row.merge("id" => 11, "forfeited" => true), row.merge("id" => 12, "points" => 0)] }
    scores = Apa::WeeklyScoreProjection.call(player, player_id: "1")
    assert_equal 1, scores.size
    assert_equal 5, scores.first.fetch(:opponent_skill_level)
    assert_equal true, scores.first.fetch(:won)
    two_zero = row.merge("points" => 2, "opponent" => row.fetch("opponent").merge("points" => 0))
    assert_equal true, Apa::WeeklyScoreProjection.call(player.merge("scores" => [two_zero]), player_id: "1").first.fetch(:won)
    assert_raises(Apa::TemporaryConnection::UnexpectedResponse) { Apa::WeeklyScoreProjection.call(player, player_id: "2") }
  end
end
