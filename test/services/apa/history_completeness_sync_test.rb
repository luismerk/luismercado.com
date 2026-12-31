require 'test_helper'

class ApaHistoryCompletenessSyncTest < ActiveSupport::TestCase
  setup do
    @owner = Apa::User.create!(email_address: 'completeness@example.test', password: 'example-passphrase', role: :admin)
    @season = Apa::HistorySession.create!(owner: @owner, external_id: '10', name: 'Fall', year: Time.current.year)
    @home, @away, @bye = %w[Home Away Bye].each_with_index.map do |name, i|
      Apa::HistoryTeam.create!(owner: @owner, session: @season, external_id: (20 + i).to_s, name: name)
    end
    @members = [@home, @away].each_with_index.map do |team, i|
      player = Apa::HistoryPlayer.create!(owner: @owner, alias_external_id: (30 + i).to_s, name: "Player #{i}")
      Apa::HistoryMembership.create!(team: team, player: player, external_id: (40 + i).to_s)
    end
  end

  def fixture(id, **attributes)
    Apa::HistoryTeamMatch.create!({ session: @season, home_team: @home, away_team: @away, external_id: id,
                                    starts_at: 2.days.ago }.merge(attributes))
  end

  test 'completeness and integrity reports count stored rows and distinguish fixture states' do
    partial = fixture('51', scores_imported_at: Time.current)
    Apa::HistoryPlayerMatch.create!(team_match: partial, position: 1, home_membership: @members[0],
                                    away_membership: @members[1], home_skill_level: 3, away_skill_level: 3, home_racks: 2, away_racks: 0, home_points: 3, away_points: 0, winner_side: 'home')
    fixture('52', away_team: @bye)
    fixture('53', starts_at: 2.days.from_now)
    fixture('54', scores_failure: 'no_valid_scores')
    fixture('55', home_points: 8, away_points: 5)
    fixture('56')
    fixture('57', starts_at: nil)
    report = Apa::HistoryCompleteness.new(owner: @owner).call
    assert_equal(
      { complete: 0, partial: 1, bye: 1, future: 1, failed: 1, awaiting_import: 1, past_unscored: 1,
        unknown_date: 1 }, report[:counts]
    )
    assert_equal({ 'no_valid_scores' => 1 }, report[:failures])
    assert_equal [2, 3, 4, 5], report[:partial_matches].sole[:missing_positions]
    integrity = Apa::HistoryIntegrity.new(owner: @owner).call
    assert_equal [1, 1, 0, 1, 7, 2, 1, 1],
                 integrity.values_at(:individual_matches, :valid_matches, :invalid_matches, :missing_dates, :team_matches, :players,
                                     :imported_team_matches, :partial_imports)
  end

  test 'manual sync stops discovery on token expiration before reaching opponents' do
    Apa::LeagueSnapshot.create!(owner: @owner, synced_at: Time.current,
                                teams: [{ 'external_id' => '20', 'players' => [{ 'alias_external_id' => '30', 'name' => 'Player 0' }], 'opponent_rosters' => { '21' => { 'players' => [{ 'alias_external_id' => '31', 'name' => 'Player 1' }] } } }])
    connection = Object.new
    connection.define_singleton_method(:fetch_alias_sessions) do |alias_id:, **|
      raise 'Unexpected opponent discovery' unless alias_id == '30'

      raise Apa::TemporaryConnection::ExpiredToken
    end
    result = Apa::ManualHistorySync.new(owner: @owner, connection: connection).call(token: 'synthetic')
    discovery = result.fetch(:batch).fetch(:discovery)
    assert_equal 'interrupted', discovery[:status]
    assert_equal 1, discovery[:requests]
    assert_equal '30', discovery.fetch(:interruption).fetch(:alias_external_id)
    assert_equal 0, result.fetch(:batch).fetch(:schedules).fetch(:requests)
    assert_equal 0, result.fetch(:batch).fetch(:matches).fetch(:requests)
    assert_equal 2, result[:players]
  end

  test 'opponent-only historical memberships expand schedule and score scope' do
    Apa::LeagueSnapshot.create!(owner: @owner, synced_at: Time.current,
                                teams: [{ 'external_id' => '20', 'players' => [{ 'alias_external_id' => '30', 'name' => 'Player 0' }], 'opponent_rosters' => { '21' => { 'players' => [{ 'alias_external_id' => '31', 'name' => 'Player 1' }] } } }])
    historical = Apa::HistoryTeam.create!(owner: @owner, session: @season, external_id: '25',
                                          name: 'Historical opponent')
    Apa::HistoryMembership.create!(team: historical, player: @members[1].player, external_id: '45')
    match = fixture('58', home_team: historical, away_team: @bye)
    scope = Apa::HistorySyncScope.new(owner: @owner)
    assert_equal(%w[30 31], scope.players.map { |player| player[:alias_external_id] })
    assert_includes scope.team_ids.pluck(:id), historical.id
    assert_includes scope.matches(Apa::HistoryTeamMatch.all), match
  end

  test 'manual sync rejects members before accessing the API' do
    @owner.update!(role: :member)
    assert_raises(Apa::TemporaryConnection::Disabled) { Apa::ManualHistorySync.new(owner: @owner, connection: Object.new).call(token: 'synthetic') }
  end
end
