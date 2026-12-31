require 'test_helper'

class ApaHistoryReconciliationTest < ActiveSupport::TestCase
  setup do
    @owner = Apa::User.create!(email_address: 'reconcile@example.test', password: 'example-passphrase')
    @first = @owner.teams.create!(name: 'Sample A')
    @second = @owner.teams.create!(name: 'Sample B')
    @service = Apa::History::Reconciliation.new(owner: @owner)
  end

  def row(team = @first, **changes)
    { team_id: team.id, year: 2024, season: 'spring', session_points: 82,
      matches_played: 10, matches_won: 4, matches_tied: 2, division_rank: 4 }.merge(changes)
  end

  def save(row)
    Apa::TeamSessionResult.create!(row)
  end

  test 'reconciles multiple teams and seasons without changing manual history' do
    saved = save(row)
    before = saved.attributes.dup
    rows = [row, row(@second), row(season: 'fall')]
    assert_no_difference('Apa::TeamSessionResult.count') do
      result = @service.call(rows: rows)
      assert_equal(%i[unchanged new new], result.map { |entry| entry[:status] })
      assert_equal result, @service.call(rows: rows)
    end
    assert_equal before, saved.reload.attributes
  end

  test 'unknown values do not overwrite known values or become zero' do
    save(row(matches_tied: nil, division_rank: nil))
    plan = @service.call(rows: [row(matches_tied: 0, session_points: nil, division_rank: nil)]).first
    assert_equal :incomplete, plan[:status]
    assert_nil plan[:stored][:matches_tied]
    assert_equal 0, plan[:incoming][:matches_tied]
    assert_includes plan[:unknown_incoming_fields], :session_points
    assert_includes plan[:unknown_stored_fields], :matches_tied
    assert_equal [], plan[:conflicting_fields]
  end

  test 'conflicting known values are surfaced and manual rows are unchanged' do
    saved = save(row)
    plan = @service.call(rows: [row(matches_won: 5, session_points: 90)]).first
    assert_equal :conflict, plan[:status]
    assert_equal %i[session_points matches_won], plan[:conflicting_fields]
    assert_equal 82, saved.reload.session_points
    assert_equal 4, saved.matches_won
  end

  test 'rejects invalid input and duplicate sessions' do
    invalid = Apa::History::Reconciliation::Invalid
    [
      [row, row(matches_won: 5)], [row(matches_won: 11)], [row(matches_tied: 7)],
      [row(matches_played: nil)], [row(year: '2024')], [row(season: 'winter')],
      [row(division_rank: 0)], [row(session_points: -1)], [row(external_id: 'not accepted')],
      [row.except(:matches_tied)], [row(session_points: nil, matches_played: nil, matches_won: nil,
                                        matches_tied: nil, division_rank: nil)], Array.new(501, row), nil
    ].each { |rows| assert_raises(invalid) { @service.call(rows: rows) } }
    assert_equal [], @service.call(rows: [])
    assert_empty @first.team_session_results
  end

  test "rejects a mixed batch containing another owner's team" do
    other = Apa::User.create!(email_address: 'other-reconcile@example.test', password: 'example-passphrase')
    other_team = other.teams.create!(name: @first.name)
    save(row(other_team))
    assert_raises(Apa::History::Reconciliation::Invalid) do
      @service.call(rows: [row, row(other_team)])
    end
    assert_raises(Apa::History::Reconciliation::Invalid) do
      @service.call(rows: [row(team_id: (2**63) - 1)])
    end
    assert_empty @first.team_session_results
  end
end
