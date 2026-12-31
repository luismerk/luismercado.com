require 'test_helper'

class Apa::HistoryPipelineTest < ActiveSupport::TestCase
  setup do
    @owner = Apa::User.create!(email_address: 'pipeline@example.test', password: 'example-passphrase', role: :admin)
    @connection = Object.new
    @players = [{ alias_external_id: '123', name: 'Player' }]
    @sessions = [{ external_id: '10', name: 'Fall', year: 2026 }, { external_id: '9', name: 'Old', year: 2010 }]
    sessions = @sessions
    @connection.define_singleton_method(:fetch_alias_sessions) { |**| sessions }
    @connection.define_singleton_method(:fetch_alias_memberships) do |session_id:, **|
      raise 'Unexpected old session' unless session_id == '10'

      [{ team_external_id: '20', team_name: 'Home', player_external_id: '30' }]
    end
  end

  test 'discovery resumes bounded batches and skips invalid identities and old sessions' do
    service = Apa::HistoryDiscovery.new(owner: @owner, connection: @connection)
    players = [{ alias_external_id: 'bad', name: 'Invalid' },
               { alias_external_id: '456', name: 'Name unavailable' }] + (@players * 2)
    args = { token: 'test', players: players, cutoff: Time.utc(2021, 1, 1) }
    first = service.call(**args, max_requests: 1)
    assert_equal 1, first[:requests]
    assert_equal 0, first[:imported_sessions]
    second = service.call(**args, max_requests: 1)
    assert_equal 1, second[:requests]
    assert_equal 1, second[:imported_sessions]
    assert_equal 0, service.call(**args)[:requests]
    assert_equal ['10'], Apa::HistorySession.where(owner: @owner).pluck(:external_id)
    assert_equal ['123'], Apa::HistoryPlayer.where(owner: @owner).pluck(:alias_external_id)
    assert_equal 1, Apa::HistoryMembership.where(team: Apa::HistoryTeam.where(owner: @owner)).count
  end

  test 'division recovery resumes roster discovery and records verified scope only once' do
    Apa::HistoryDiscovery.new(owner: @owner, connection: @connection).call(token: 'test', players: @players,
                                                                           cutoff: Time.utc(2021, 1, 1))
    @connection.define_singleton_method(:fetch_history_leagues) { |**| [{ id: '1', slug: 'league' }] }
    @connection.define_singleton_method(:fetch_history_divisions) { |**| ['40'] }
    @connection.define_singleton_method(:fetch_history_division_teams) { |**| [{ id: '21', name: 'Division team' }] }
    @connection.define_singleton_method(:fetch_history_roster) do |**|
      [{ alias_id: '124', id: '31', name: 'Teammate' }]
    end
    service = Apa::HistoryDivisionRecovery.new(owner: @owner, connection: @connection)
    args = { token: 'test', players: @players, cutoff: Time.utc(2021, 1, 1) }
    assert_equal 2, service.call(**args, max_requests: 2)[:requests]
    result = service.call(**args)
    assert_equal 2, result[:requests]
    assert_equal 1, result[:imported_teams]
    season = Apa::HistorySession.find_by!(owner: @owner, external_id: '10')
    team = Apa::HistoryTeam.find_by!(owner: @owner, external_id: '21')
    assert_equal [team.id], season.division_recovery_state.fetch('owned_team_ids')
    assert season.division_recovery_state.fetch('owned_scope_complete')
    assert_equal '124', Apa::HistoryMembership.find_by!(team: team).player.alias_external_id
    assert_equal 0, service.call(**args)[:requests]
  end

  test 'schedule import preserves scores and does not expand to schedule opponents' do
    Apa::HistoryDiscovery.new(owner: @owner, connection: @connection).call(token: 'test', players: @players,
                                                                           cutoff: Time.utc(2021, 1, 1))
    team = Apa::HistoryTeam.find_by!(owner: @owner, external_id: '20')
    rows = [{ external_id: '50', home: { external_id: '20', name: 'Home' }, away: { external_id: '22', name: 'Away' },
              starts_at: '2026-10-01T00:00:00Z', week: 1, scores: { 'home' => 8, 'away' => 5 } }]
    @connection.define_singleton_method(:fetch_historical_team_schedule) do |team_id:, **|
      raise 'Unexpected team' unless team_id == '20'

      rows
    end
    service = Apa::HistoryScheduleImport.new(owner: @owner, connection: @connection)
    args = { token: 'test', cutoff: Time.utc(2021, 1, 1) }
    assert_equal 1, service.call(**args)[:imported_teams]
    match = Apa::HistoryTeamMatch.find_by!(session: team.session, external_id: '50')
    assert_equal [8, 5], [match.home_points, match.away_points]
    assert_nil match.away_team.membership_discovered_at
    assert_equal 0, service.call(**args)[:requests]
    team.reload.update!(schedule_imported_at: 2.days.ago)
    rows.first.delete(:scores)
    assert_equal 1, service.call(**args)[:requests]
    assert_equal [8, 5], [match.reload.home_points, match.away_points]
    assert_equal 1, Apa::HistoryTeamMatch.where(session: team.session).count
  end
end
