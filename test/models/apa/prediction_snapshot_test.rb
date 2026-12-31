require 'test_helper'

module Apa
  class PredictionSnapshotTest < ActiveSupport::TestCase
    setup do
      travel_to Time.utc(2026, 12, 31, 12)
      @owner = captain('captain@example.test')
      @start = 1.day.from_now
      synchronize(@owner)
    end

    teardown { travel_back }

    test 'captures a prospective integer-score forecast under the owner and stamps server time' do
      snapshot = @owner.prediction_snapshots.create!(attributes.merge(captured_at: 2.days.ago))
      assert_equal Time.current, snapshot.captured_at
      assert_equal 10, snapshot.score_distribution.first['points']
      assert_equal [snapshot], @owner.prediction_snapshots.reload.to_a
      assert_empty captain('other@example.test').prediction_snapshots
    end

    test 'first forecast is unique per owner, match, model and scenario in Rails and PostgreSQL' do
      snapshot = @owner.prediction_snapshots.create!(attributes)
      duplicate = @owner.prediction_snapshots.build(attributes)
      assert_not duplicate.valid?
      assert duplicate.errors[:match_external_id].present?
      assert_raises(ActiveRecord::RecordNotUnique) do
        PredictionSnapshot.transaction(requires_new: true) do
          PredictionSnapshot.insert_all!([snapshot.attributes.except('id')])
        end
      end
      assert @owner.prediction_snapshots.create!(attributes.merge(strategy: 'margin')).persisted?
      assert @owner.prediction_snapshots.create!(attributes.merge(model_version: 'next')).persisted?
      other = captain('other@example.test')
      synchronize(other)
      assert other.prediction_snapshots.create!(attributes).persisted?
    end

    test 'rejects missing ownership, wrong opponent, stale or scored matches and backdating' do
      other = captain('other@example.test')
      assert_not other.prediction_snapshots.build(attributes).valid?
      assert_not @owner.prediction_snapshots.build(attributes.merge(opponent_team_external_id: '999')).valid?
      assert_not @owner.prediction_snapshots.build(attributes.merge(scheduled_start_at: 2.days.from_now)).valid?
      synchronize(@owner, scored: true)
      assert_not @owner.prediction_snapshots.build(attributes).valid?
      synchronize(@owner)
      travel_to @start
      assert_not @owner.prediction_snapshots.build(attributes.merge(captured_at: 2.days.ago)).valid?
    end

    test 'rejects practice-only owner and roster identity mismatches' do
      @owner.update!(role: 'practice_only')
      assert_not @owner.prediction_snapshots.build(attributes).valid?
      @owner.update!(role: 'captain')
      payload = attributes
      payload[:matchups].first['own_alias_external_id'] = '999'
      assert_not @owner.prediction_snapshots.build(payload).valid?
    end

    test 'rejects fractional scores, reused aliases and inconsistent score mass or odds' do
      payload = attributes
      payload[:score_distribution].first['points'] = 10.5
      assert_not @owner.prediction_snapshots.build(payload).valid?
      payload = attributes
      payload[:matchups][1]['own_alias_external_id'] = payload[:matchups][0]['own_alias_external_id']
      assert_not @owner.prediction_snapshots.build(payload).valid?
      payload = attributes
      payload[:score_distribution].first['points'] = 9
      assert_not @owner.prediction_snapshots.build(payload).valid?
      assert_not @owner.prediction_snapshots.build(attributes.merge(win_probability: 0.8, loss_probability: 0.2)).valid?
    end

    test 'persisted snapshots cannot be changed or deleted through record APIs' do
      snapshot = @owner.prediction_snapshots.create!(attributes)
      assert_raises(ActiveRecord::ReadOnlyRecord) { snapshot.update!(strategy: 'margin') }
      snapshot.reload
      assert_raises(ActiveRecord::ReadOnlyRecord) { snapshot.update_columns(strategy: 'margin') }
      assert_raises(ActiveRecord::ReadOnlyRecord) { snapshot.destroy! }
      assert_raises(ActiveRecord::ReadOnlyRecord) { snapshot.delete }
      assert_equal 'points', snapshot.reload.strategy
      assert_raises(ActiveRecord::DeleteRestrictionError) { @owner.destroy! }
    end

    test 'database rejects nonprospective timestamps even when validations are bypassed' do
      snapshot = @owner.prediction_snapshots.create!(attributes)
      row = snapshot.attributes.except('id').merge('strategy' => 'margin', 'captured_at' => @start)
      assert_raises(ActiveRecord::StatementInvalid) do
        PredictionSnapshot.transaction(requires_new: true) { PredictionSnapshot.insert_all!([row]) }
      end
    end

    private

    def captain(email)
      User.create!(email_address: email, password: 'synthetic-passphrase', role: 'captain',
                   practice_display_name: 'Captain')
    end

    def synchronize(owner, scored: false)
      snapshot = owner.league_snapshot || owner.build_league_snapshot
      snapshot.update!(synced_at: Time.current, teams: [{
        external_id: '101', in_latest_sync: true, players: roster(200),
        schedule: { matches: [{ external_id: '301', starts_at: @start.iso8601,
                                home: { external_id: '101' }, away: { external_id: '102' },
                                scored: scored, status: scored ? 'COMPLETED' : 'SCHEDULED' }] },
        opponent_rosters: { '102' => { players: roster(400) } }
      }.deep_stringify_keys])
      snapshot.reload
    end

    def roster(base)
      5.times.map { |index| { alias_external_id: (base + index).to_s, skill_level: 3 } }
    end

    def attributes
      {
        team_external_id: '101', opponent_team_external_id: '102', match_external_id: '301',
        model_version: 'current-v1', strategy: 'points', lineup_approach: 'best', scheduled_start_at: @start,
        matchups: 5.times.map do |index|
          { 'own_alias_external_id' => (200 + index).to_s, 'opponent_alias_external_id' => (400 + index).to_s,
            'own_skill_level' => 3, 'opponent_skill_level' => 3, 'own_sample_size' => 2, 'opponent_sample_size' => 1,
            'score_distribution' => PredictionSnapshotPayload::INDIVIDUAL_SCORES.map do |points, opponent|
              { 'points' => points, 'opponent_points' => opponent, 'probability' => points == 2 && opponent == 1 ? 1.0 : 0.0 }
            end }
        end,
        score_distribution: [{ 'points' => 10, 'opponent_points' => 5, 'probability' => 1.0 }],
        win_probability: 1.0, tie_probability: 0.0, loss_probability: 0.0
      }
    end
  end
end
