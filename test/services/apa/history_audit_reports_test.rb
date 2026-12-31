require 'test_helper'

class ApaHistoryAuditReportsTest < ActiveSupport::TestCase
  setup do
    @owner = Apa::User.create!(email_address: 'audit-reports@example.test', password: 'example-passphrase',
                               role: :admin)
    @other = Apa::User.create!(email_address: 'audit-other@example.test', password: 'example-passphrase', role: :admin)
    @now = Time.utc(2026, 12, 25)
    @season = Apa::HistorySession.create!(owner: @owner, external_id: '10', name: 'Spring', year: 2027)
    @home, @away = %w[Home Away].each_with_index.map do |name, i|
      Apa::HistoryTeam.create!(owner: @owner, session: @season, external_id: (20 + i).to_s, name: name)
    end
    @members = [@home, @away].each_with_index.map do |team, i|
      player = Apa::HistoryPlayer.create!(owner: @owner, alias_external_id: (30 + i).to_s, name: "Player #{i}")
      Apa::HistoryMembership.create!(team: team, player: player, external_id: (40 + i).to_s)
    end
  end

  def match(id, starts_at:, points:, imported_at: @now, positions: 1)
    record = Apa::HistoryTeamMatch.create!(session: @season, home_team: @home, away_team: @away, external_id: id,
                                           starts_at: starts_at, home_points: points[0], away_points: points[1], scores_imported_at: imported_at)
    positions.times do |i|
      Apa::HistoryPlayerMatch.create!(team_match: record, position: i + 1, home_membership: @members[0],
                                      away_membership: @members[1], home_skill_level: 3, away_skill_level: 3, home_racks: 2, away_racks: 0, home_points: 3, away_points: 0, winner_side: 'home')
    end
    record
  end

  test 'reconciliation reports plausible partials, unresolved totals and missing scores without modifying results' do
    match('51', starts_at: @now - 3.days, points: [3, 0])
    match('52', starts_at: @now - 2.days, points: [5, 2])
    match('53', starts_at: @now - 1.day, points: [2, 0])
    match('54', starts_at: @now - 4.days, points: [nil, nil])
    assert_no_difference('Apa::HistoryPlayerMatch.count') do
      report = Apa::HistoryScoreReconciliation.new(owner: @owner).call
      assert_equal 1, report[:counts][:partial_matching]
      assert_equal 1, report[:counts][:team_exceeds]
      assert_equal 1, report[:counts][:individual_exceeds]
      assert_equal 2, report[:bonus_counts][:partial_plausible]
      assert_equal 1, report[:bonus_counts][:unresolved]
      assert_equal 1, report[:bonus_counts][:missing_team_score]
      assert_equal 3, report[:discrepancy_count]
      assert_equal(%w[53 52 54], report[:discrepancies].map { |row| row[:id] })
      assert_equal [2, 3, 4, 5], report[:discrepancies].first[:missing_positions]
      assert_equal(3, report[:difference_distribution].sum { |row| row[:count] })
    end
    assert_equal 0, Apa::HistoryScoreReconciliation.new(owner: @other).call[:discrepancy_count]
  end

  test 'temporal audit flags future scores and duplicate score signatures but not unscored fixtures' do
    match('61', starts_at: @now - 1.day, points: [3, 0])
    match('62', starts_at: @now + 1.day, points: [3, 0])
    match('63', starts_at: @now + 2.days, points: [nil, nil], imported_at: nil, positions: 0)
    report = Apa::HistoryTemporalAudit.new(owner: @owner).call(now: @now)
    assert_equal(
      { repeated_match_ids: 0, identical_score_groups: 1, future_scored: 1, future_session_scored: 2,
        imported_before_start: 1 }, report[:counts]
    )
    assert_equal(['62'], report[:future_scored].map { |row| row[:id] })
    assert_equal(['62'], report[:imported_before_start].map { |row| row[:id] })
    assert_equal %w[61 62], report[:identical_score_groups].sole.map { |row| row[:id] }.sort
    assert_not report[:future_scored].sole.key?(:signature)
    assert Apa::HistoryTemporalAudit.new(owner: @other).call(now: @now)[:counts].values.all?(&:zero?)
  end
end
