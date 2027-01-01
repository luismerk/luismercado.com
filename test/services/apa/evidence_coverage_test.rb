require 'test_helper'

class ApaEvidenceCoverageTest < ActiveSupport::TestCase
  test 'prediction evidence excludes future and undated scores and preserves both perspectives' do
    owner = Apa::User.create!(email_address: 'evidence-coverage@example.test', password: 'example-passphrase',
                              role: :admin)
    season = Apa::HistorySession.create!(owner: owner, external_id: '10', name: 'Fall', year: Time.current.year)
    home, away = %w[Home Away].each_with_index.map do |name, i|
      Apa::HistoryTeam.create!(owner: owner, session: season, external_id: (20 + i).to_s, name: name,
                               membership_discovered_at: Time.current)
    end
    members = [home, away].each_with_index.map do |team, i|
      player = Apa::HistoryPlayer.create!(owner: owner, alias_external_id: (30 + i).to_s, name: "Player #{i}")
      Apa::HistoryMembership.create!(team: team, player: player, external_id: (40 + i).to_s)
    end
    [2.days.ago, 2.days.from_now, nil].each_with_index do |date, i|
      match = Apa::HistoryTeamMatch.create!(session: season, home_team: home, away_team: away,
                                            external_id: (50 + i).to_s, starts_at: date, home_points: 5, away_points: 2, scores_imported_at: Time.current)
      Apa::HistoryPlayerMatch.create!(team_match: match, position: 1, home_membership: members[0],
                                      away_membership: members[1], home_skill_level: 3, away_skill_level: 4, home_racks: 2, away_racks: 1, home_points: 2, away_points: 1, winner_side: 'home')
    end
    result = Apa::HistoryEvidence.new(owner: owner).call(all: true)
    assert_equal [3, 2, 1, 1, 1],
                 result[:coverage].values_at(:stored, :excluded, :eligible, :future_date, :missing_date)
    assert_equal ['50'], result[:history_evidence].keys
    scores = result[:history_evidence].fetch('50').fetch(:scores)
    assert_equal([['30', 2, 1, true], ['31', 1, 2, false]], scores.map do |row|
      row.values_at(:alias_external_id, :points, :opponent_points, :won)
    end)
    Apa::LeagueSnapshot.create!(owner: owner, synced_at: Time.current, teams: [
      { 'players' => [{ 'name' => 'Player 0', 'alias_external_id' => '30', 'skill_level' => 3 }],
        'opponent_rosters' => { '21' => { 'players' => [
          { 'name' => 'Player 1', 'alias_external_id' => '31', 'skill_level' => 4 },
          { 'name' => 'New player', 'alias_external_id' => '32', 'skill_level' => nil }
        ] } } }
    ])
    coverage = Apa::DataCoverage.new(owner: owner).call
    by_alias = coverage.fetch(:player_coverage).index_by { |row| row[:alias_external_id] }
    assert_equal %w[30 31 32], by_alias.keys.sort
    %w[30 31].each do |id|
      assert_equal [3, 3, 1, 1, 1], by_alias.fetch(id).values_at(
        :imported_matches, :current_skill_matches, :eligible_matches, :eligible_current_skill_matches, :missing_schedules
      )
      assert_nil by_alias.fetch(id)[:official_matches]
    end
    assert_equal 0, by_alias.fetch('32')[:imported_matches]
    assert_nil by_alias.fetch('32')[:pending_sessions]
    assert_not by_alias.fetch('32')[:discovery_checked]
    assert_equal [3, 3, 0, 3],
                 coverage.values_at(:eligible_matches, :imported_matches, :pending_matches, :partial_matches)
    assert_equal %w[20 21], coverage[:missing_schedules].map { |row| row[:id] }.sort
    assert_equal([1, 1, 1], coverage[:partial_details].map { |row| row[:imported_positions] })
  end

  test 'discovery errors distinguish retryable transport failures from authorization and validation failures' do
    connection = Apa::TemporaryConnection
    cases = [
      [Apa::HistoryDiscoveryError::BudgetExpired, 'batch_time_budget', true],
      [connection::Throttled, 'rate_limited', true],
      [connection::ExpiredToken, 'authorization_expired', false],
      [connection::InvalidToken, 'authorization_rejected', false],
      [connection::RejectedToken, 'authorization_rejected', false],
      [connection::Unavailable, 'connection_unavailable', true],
      [connection::UnexpectedResponse, 'unexpected_response', false],
      [connection::ForbiddenTeam, 'access_denied', false],
      [connection::Disabled, 'sync_disabled', false],
      [connection::Error, 'unknown_connection_error', false]
    ]
    cases.each do |type, reason, retryable|
      assert_equal({ reason: reason, retryable: retryable },
                   Apa::HistoryDiscoveryError.describe(type.new('private provider text')))
    end
  end
end
