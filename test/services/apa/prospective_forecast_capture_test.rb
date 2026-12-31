require 'test_helper'

module Apa
  class ProspectiveForecastCaptureTest < ActiveSupport::TestCase
    setup do
      travel_to Time.utc(2026, 12, 31, 12)
      @owner = User.create!(email_address: 'capture@example.test', password: 'synthetic-passphrase',
                            role: 'captain', practice_display_name: 'Captain')
      @start = 1.day.from_now
      synchronize
    end

    teardown { travel_back }

    test 'uses the real TypeScript predictor and saves the first capture only' do
      import_history
      snapshot = capture
      assert snapshot.persisted?
      assert_equal 'best', snapshot.lineup_approach
      assert_equal 'points', snapshot.strategy
      assert_equal 5, snapshot.matchups.size
      assert(snapshot.matchups.any? { |pair| pair['own_sample_size'].positive? })
      assert(snapshot.score_distribution.all? do |row|
        row['points'].is_a?(Integer) && row['opponent_points'].is_a?(Integer)
      end)
      assert_equal snapshot.id, capture.id
      assert_equal 1, @owner.prediction_snapshots.count
      assert_not_equal snapshot.id, capture(strategy: 'win').id
    end

    test 'no evidence and unavailable lineup do not create records' do
      assert_nil capture
      import_history
      @owner.match_plans.create!(team_external_id: '101', match_external_id: '301',
                                 availability: { '200' => 'unavailable' })
      assert_nil capture
      assert_empty @owner.prediction_snapshots
    end

    test 'cannot capture a foreign, scored or started match' do
      assert_raises(ProspectiveForecastCapture::Ineligible) { capture(team_external_id: '999') }
      synchronize(scored: true)
      assert_raises(ProspectiveForecastCapture::Ineligible) { capture }
      synchronize
      travel_to @start
      assert_raises(ProspectiveForecastCapture::Ineligible) { capture }
      assert_empty @owner.prediction_snapshots
    end

    test 'past import timestamps and strictly earlier match dates are required' do
      import_history(starts_at: 1.day.from_now)
      assert_nil capture
      assert_empty @owner.prediction_snapshots
    end

    private

    def capture(**)
      ProspectiveForecastCapture.new(owner: @owner).call(team_external_id: '101',
                                                         match_external_id: '301', **)
    end

    def synchronize(scored: false)
      snapshot = @owner.league_snapshot || @owner.build_league_snapshot
      snapshot.update!(synced_at: Time.current, teams: [{
        external_id: '101', name: 'Own', in_latest_sync: true, players: roster(200),
        schedule: { matches: [{ external_id: '301', starts_at: @start.iso8601,
                                home: { external_id: '101' }, away: { external_id: '102' },
                                scored: scored, status: scored ? 'COMPLETED' : 'SCHEDULED' }] },
        opponent_rosters: { '102' => { players: roster(400) } }
      }.deep_stringify_keys])
      snapshot.reload
    end

    def roster(base)
      5.times.map do |index|
        { external_id: (base + index).to_s, alias_external_id: (base + index + 1000).to_s, skill_level: 3,
          name: 'Player' }
      end
    end

    def import_history(starts_at: 1.month.ago)
      session = HistorySession.create!(owner: @owner, external_id: '800', name: 'Synthetic', year: 2026)
      home = HistoryTeam.create!(owner: @owner, session: session, external_id: '101', name: 'Own')
      away = HistoryTeam.create!(owner: @owner, session: session, external_id: '102', name: 'Opponent')
      match = HistoryTeamMatch.create!(session: session, home_team: home, away_team: away, external_id: '900',
                                       starts_at: starts_at)
      5.times do |i|
        memberships = [[home, 200], [away, 400]].map do |team, base|
          player_id = (base + i).to_s
          player = HistoryPlayer.create!(owner: @owner, alias_external_id: (base + i + 1000).to_s, name: 'Player')
          HistoryMembership.create!(team: team, player: player, external_id: player_id)
        end
        HistoryPlayerMatch.create!(team_match: match, home_membership: memberships[0], away_membership: memberships[1],
                                   position: i + 1, home_skill_level: 3, away_skill_level: 3,
                                   home_points: 2, away_points: 1, home_racks: 4, away_racks: 2, winner_side: 'home')
      end
    end
  end
end
