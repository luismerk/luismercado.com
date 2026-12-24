require "test_helper"

class Apa::MatchScoreProjectionTest < ActiveSupport::TestCase
  def score(id, player, position, won, points)
    { "id" => id, "player" => { "id" => player }, "matchPositionNumber" => position,
      "skillLevel" => 4, "eightBallWins" => won ? 4 : 2, "winLoss" => won ? "W" : "L",
      "eightBallMatchPointsEarned" => points, "matchForfeited" => false,
      "incompleteMatch" => false, "doublesMatch" => false }
  end

  test "pairs by position rather than array order and excludes incomplete games" do
    home = [score(11, 101, 1, true, 2), score(12, 102, 2, false, 1), score(13, 103, 3, true, 2)]
    away = [score(22, 202, 2, true, 2), score(21, 201, 1, false, 0), score(23, 203, 3, false, 1)]
    away.last["incompleteMatch"] = true
    match = { "id" => 50, "type" => "EIGHT", "isFinalized" => true, "isScored" => true,
      "home" => { "id" => 1 }, "away" => { "id" => 2 },
      "results" => [{ "homeAway" => "AWAY", "scores" => away }, { "homeAway" => "HOME", "scores" => home }] }
    rows = Apa::MatchScoreProjection.call(match, match_id: "50", team_id: "1")
    assert_equal 4, rows.size
    assert_equal "201", rows.first.fetch(:opponent_external_id)
    assert_equal 0, rows.first.fetch(:opponent_points)
    assert_equal true, rows.first.fetch(:won)
    assert_equal "202", rows.third.fetch(:opponent_external_id)
    assert_raises(Apa::TemporaryConnection::UnexpectedResponse) do
      Apa::MatchScoreProjection.call(match, match_id: "50", team_id: "3")
    end
  end
  test "rejects illegal joint scores and scores inconsistent with winner" do
    [[3, 1], [1, 0], [0, 2], [2, 2]].each do |winner_points, loser_points|
      match = { "id" => 50, "type" => "EIGHT", "isFinalized" => true, "isScored" => true,
        "home" => { "id" => 1 }, "away" => { "id" => 2 },
        "results" => [{ "homeAway" => "HOME", "scores" => [score(11, 101, 1, true, winner_points)] },
          { "homeAway" => "AWAY", "scores" => [score(21, 201, 1, false, loser_points)] }] }
      assert_empty Apa::MatchScoreProjection.call(match, match_id: "50", team_id: "1")
    end
  end
end
