require "test_helper"

class ApaRostersTest < ActiveSupport::TestCase
  def input
    { "team_name" => "  Example Team  ", "players" => [
      { "name" => " Player A ", "skill_level" => 3 },
      { "name" => "Player B", "skill_level" => nil }
    ] }
  end

  def fetch_roster(data = input)
    Apa::Rosters::ManualProvider.new(data).fetch_roster.to_h
  end

  test "returns an internal normalized snapshot with explicit source and unknown skill level" do
    assert_equal({
      source: "manual", format: "8-ball", team_name: "Example Team",
      players: [{ name: "Player A", skill_level: 3 }, { name: "Player B", skill_level: nil }]
    }, fetch_roster)
  end

  test "allows a partial draft and up to eight players, including namesakes" do
    [1, 8].each do |count|
      data = input.merge("players" => Array.new(count) { { "name" => "Player", "skill_level" => 7 } })
      assert_equal count, fetch_roster(data)[:players].size
    end
  end

  test "rejects malformed structures and unexpected data fields" do
    [nil, [], "roster", {}, input.merge("source" => "apa"), input.merge("players" => [nil]),
      input.merge("players" => [{ "name" => "P", "skill_level" => 2, "member_id" => "not accepted" }]),
      input.merge("players" => []), input.merge("players" => Array.new(9, input["players"].first))
    ].each do |data|
      assert_raises(Apa::Rosters::Snapshot::Invalid) { fetch_roster(data) }
    end
  end

  test "rejects invalid names and skill levels without echoing input" do
    ["", "  ", "x" * 81, "bad\nname", nil, 42].each do |name|
      assert_raises(Apa::Rosters::Snapshot::Invalid) { fetch_roster(input.merge("team_name" => name)) }
    end
    [1, 8, "3", 3.5, true, {}].each do |skill|
      data = input.merge("players" => [{ "name" => "Player", "skill_level" => skill }])
      assert_raises(Apa::Rosters::Snapshot::Invalid) { fetch_roster(data) }
    end
  end
end
