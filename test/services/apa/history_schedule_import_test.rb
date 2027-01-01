require 'test_helper'

class Apa::HistoryScheduleImportTest < ActiveSupport::TestCase
  setup do
    @owner = Apa::User.create!(email_address: 'schedule-import@example.test', password: 'example-passphrase',
                               role: :admin)
    @session = Apa::HistorySession.create!(owner: @owner, external_id: '10', name: 'Fall', year: 2026)
    @requests = []
    @responses = {}
    requests = @requests
    responses = @responses
    @connection = Object.new
    @connection.define_singleton_method(:fetch_historical_team_schedule) do |team_id:, **|
      requests << team_id
      response = responses.fetch(team_id)
      raise response if response.is_a?(Exception)

      response
    end
  end

  def create_team(id, session: @session, discovered: true, imported_at: nil)
    Apa::HistoryTeam.create!(owner: session.owner, session: session, external_id: id, name: "Team #{id}",
                             membership_discovered_at: discovered ? Time.current : nil, schedule_imported_at: imported_at)
  end

  def match_row(id, home_id:, away_id:, starts_at: '2026-10-01T00:00:00Z', scores: nil)
    { external_id: id, home: { external_id: home_id, name: "Team #{home_id}" },
      away: away_id && { external_id: away_id, name: "Team #{away_id}" },
      starts_at: starts_at, week: 1, scores: scores }
  end

  def import(owner: @owner, **)
    Apa::HistoryScheduleImport.new(owner: owner, connection: @connection).call(token: 'synthetic', **)
  end

  test 'nonadministrators cannot initiate historical schedule requests' do
    member = Apa::User.create!(email_address: 'schedule-member@example.test', password: 'example-passphrase',
                               role: :captain)
    session = Apa::HistorySession.create!(owner: member, external_id: '10', name: 'Fall', year: 2026)
    team = create_team('20', session: session)
    assert_equal({ imported_teams: 0, requests: 0, status: 'interrupted' }, import(owner: member))
    assert_empty @requests
    assert_nil team.reload.schedule_imported_at
  end

  test 'only owner-discovered in-scope stale teams are requested within the batch limit' do
    first = create_team('20')
    stale = create_team('21', imported_at: 2.days.ago)
    fresh = create_team('22', imported_at: 1.hour.ago)
    undiscovered = create_team('23', discovered: false)
    old_session = Apa::HistorySession.create!(owner: @owner, external_id: '9', name: 'Old', year: 2020)
    old = create_team('24', session: old_session)
    other = Apa::User.create!(email_address: 'schedule-other@example.test', password: 'example-passphrase',
                              role: :admin)
    other_session = Apa::HistorySession.create!(owner: other, external_id: '10', name: 'Fall', year: 2026)
    foreign = create_team('20', session: other_session)
    @responses.merge!('20' => [], '21' => [])

    cutoff = Time.utc(2021, 1, 1)
    assert_equal({ imported_teams: 1, requests: 1, status: 'complete_batch' }, import(cutoff: cutoff, max_requests: 1))
    assert_equal ['20'], @requests
    assert_not_nil first.reload.schedule_imported_at
    assert_equal({ imported_teams: 1, requests: 1, status: 'complete_batch' }, import(cutoff: cutoff, max_requests: 1))
    assert_equal %w[20 21], @requests
    assert_operator stale.reload.schedule_imported_at, :>, 1.day.ago
    assert_operator fresh.reload.schedule_imported_at, :>, 1.day.ago
    [undiscovered, old, foreign].each { |team| assert_nil team.reload.schedule_imported_at }
    assert_equal 0, import(cutoff: cutoff)[:requests]
  end

  test 'explicit team selection and exhausted request or time budgets avoid unrelated requests' do
    first = create_team('20')
    selected = create_team('21')
    @responses['21'] = []

    assert_equal 0, import(team_ids: [selected.id], max_requests: 0)[:requests]
    assert_equal 0, import(team_ids: [selected.id], time_budget: 0)[:requests]
    assert_empty @requests
    assert_equal 1, import(team_ids: [selected.id])[:imported_teams]
    assert_equal ['21'], @requests
    assert_nil first.reload.schedule_imported_at
    assert_not_nil selected.reload.schedule_imported_at
  end

  test 'explicit scope recovers indirectly discovered teams without expanding to unrelated teams' do
    selected = create_team('20', discovered: false)
    unrelated = create_team('21', discovered: false)
    @responses['20'] = []

    assert_equal 1, import(team_ids: [selected.id])[:imported_teams]
    assert_equal ['20'], @requests
    assert_not_nil selected.reload.schedule_imported_at
    assert_nil unrelated.reload.schedule_imported_at
    assert_nil selected.membership_discovered_at
  end

  test 'skips pre-cutoff and missing opponent fixtures while preserving zero scores' do
    team = create_team('20')
    @responses['20'] = [
      match_row('50', home_id: '20', away_id: '21', starts_at: '2026-01-01T00:00:00Z'),
      match_row('51', home_id: '20', away_id: nil),
      match_row('52', home_id: '20', away_id: '22', scores: { 'home' => 0, 'away' => 15 })
    ]

    assert_equal 1, import(cutoff: Time.utc(2026, 6, 1))[:imported_teams]
    match = Apa::HistoryTeamMatch.where(session: @session).sole
    assert_equal '52', match.external_id
    assert_equal [0, 15], [match.home_points, match.away_points]
    assert_equal team.id, match.home_team_id
    assert_nil match.away_team.membership_discovered_at
    assert_not Apa::HistoryTeam.exists?(owner: @owner, external_id: '21')
  end

  test 'interrupted batch retains completed teams and retries the unfinished team on next run' do
    first = create_team('20')
    second = create_team('21')
    @responses['20'] = [match_row('50', home_id: '20', away_id: '22')]
    @responses['21'] = Apa::TemporaryConnection::Throttled.new('synthetic failure')

    assert_equal({ imported_teams: 1, requests: 2, status: 'interrupted' }, import)
    assert_equal %w[20 21], @requests
    completed_at = first.reload.schedule_imported_at
    assert_not_nil completed_at
    assert_nil second.reload.schedule_imported_at
    assert_equal ['50'], Apa::HistoryTeamMatch.where(session: @session).pluck(:external_id)

    @responses['21'] = [match_row('51', home_id: '21', away_id: '23')]
    assert_equal({ imported_teams: 1, requests: 1, status: 'complete_batch' }, import)
    assert_equal %w[20 21 21], @requests
    assert_equal completed_at, first.reload.schedule_imported_at
    assert_not_nil second.reload.schedule_imported_at
    assert_equal %w[50 51], Apa::HistoryTeamMatch.where(session: @session).order(:external_id).pluck(:external_id)
  end

  test 'conflicting persisted team session rolls back the entire team schedule' do
    team = create_team('20')
    old_session = Apa::HistorySession.create!(owner: @owner, external_id: '9', name: 'Old', year: 2025)
    conflict = create_team('22', session: old_session, discovered: false)
    @responses['20'] = [
      match_row('50', home_id: '20', away_id: '21'),
      match_row('51', home_id: '20', away_id: '22')
    ]

    assert_equal({ imported_teams: 0, requests: 1, status: 'interrupted' }, import(team_ids: [team.id]))
    assert_nil team.reload.schedule_imported_at
    assert_equal old_session.id, conflict.reload.session_id
    assert_not Apa::HistoryTeam.exists?(owner: @owner, external_id: '21')
    assert_empty Apa::HistoryTeamMatch.where(session: @session)
  end
end
