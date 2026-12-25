require "test_helper"

class Apa::ScheduleProjectionTest < ActiveSupport::TestCase
  def fixture(id = 100)
    {
      "id" => id, "week" => 1, "startTime" => "2027-01-06T19:00:00-05:00",
      "status" => "COMPLETED", "isScored" => true,
      "home" => { "id" => 12, "name" => "Example Home", "ignored" => "extra" },
      "away" => { "id" => "13", "name" => "Example Away" },
      "location" => { "name" => "Example Venue", "ignored" => "extra" },
      "results" => [
        { "homeAway" => "AWAY", "points" => { "total" => 0 } },
        { "homeAway" => "HOME", "points" => { "total" => 15 } }
      ],
      "ignored" => "extra"
    }
  end

  def project(rows, team_id: "12")
    Apa::ScheduleProjection.call(rows, team_id: team_id)
  end

  test "projects only supported fields and preserves score orientation for both team sides" do
    expected = {
      external_id: "100", week: 1, starts_at: "2027-01-06T19:00:00-05:00",
      status: "COMPLETED", scored: true,
      home: { external_id: "12", name: "Example Home" },
      away: { external_id: "13", name: "Example Away" },
      venue: "Example Venue", scores: { "home" => 15, "away" => 0 }
    }
    assert_equal [expected], project([fixture])
    assert_equal [expected], project([fixture], team_id: "13")
  end

  test "preserves unknown schedule metadata and a missing opponent without inventing a score" do
    row = { "id" => 101, "home" => { "id" => 12, "name" => nil }, "away" => nil }
    assert_equal [{
      external_id: "101", week: nil, starts_at: nil, status: nil,
      scored: nil, home: { external_id: "12", name: nil }, away: nil,
      venue: nil, scores: nil
    }], project([row])
    assert_empty project([])
  end

  test "incomplete or ambiguous score pairs remain unknown without discarding the fixture" do
    home, away = fixture.fetch("results").reverse
    cases = [
      nil, [], [home], [home, away, away], [home, home],
      [home, away.merge("homeAway" => "UNKNOWN")],
      [home, away.merge("points" => { "total" => -1 })],
      [home, away.merge("points" => { "total" => "0" })],
      [home, away.merge("points" => nil)],
      [home, nil]
    ]
    cases.each do |results|
      match = project([fixture.merge("results" => results)]).sole
      assert_equal "100", match.fetch(:external_id)
      assert_nil match.fetch(:scores), "Expected unknown scores for #{results.inspect}"
      assert_equal true, match.fetch(:scored)
    end

    zero = { "homeAway" => "HOME", "points" => { "total" => 0 } }
    assert_equal({ "home" => 0, "away" => 0 }, project([fixture.merge("results" => [zero, away])]).sole.fetch(:scores))
  end

  test "rejects unrelated matches and duplicate normalized match identifiers" do
    unrelated = fixture(101).merge("home" => { "id" => 14 }, "away" => { "id" => 15 })
    assert_raises(Apa::TemporaryConnection::UnexpectedResponse) { project([fixture, unrelated]) }
    assert_raises(Apa::TemporaryConnection::UnexpectedResponse) { project([fixture, fixture("100")]) }
  end

  test "rejects unsupported input and malformed schedule fields" do
    invalid_rows = [
      nil, "not a match", fixture(0), fixture("01"), fixture("invalid"),
      fixture.merge("home" => "12"),
      fixture.merge("away" => { "id" => nil }),
      fixture.merge("week" => -1), fixture.merge("week" => "1"),
      fixture.merge("isScored" => "true"),
      fixture.merge("startTime" => "2027-01-06T19:00:00"),
      fixture.merge("startTime" => "2027-13-06T19:00:00Z"),
      fixture.merge("location" => "Example Venue"),
      fixture.merge("status" => "x" * 81),
      fixture.merge("location" => { "name" => "Invalid\nVenue" })
    ]
    invalid_rows.each do |row|
      error = assert_raises(Apa::TemporaryConnection::UnexpectedResponse) { project([row]) }
      assert_equal "Unsupported APA schedule.", error.message
    end
    assert_raises(Apa::TemporaryConnection::UnexpectedResponse) { project({}) }
  end

  test "accepts the supported schedule size and rejects oversized batches" do
    rows = 200.times.map { |index| fixture(100 + index) }
    assert_equal 200, project(rows).length
    assert_raises(Apa::TemporaryConnection::UnexpectedResponse) { project(rows + [fixture(300)]) }
  end
end
