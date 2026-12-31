require 'test_helper'

class Apa::HistoryMatchImportTest < ActiveSupport::TestCase
  test 'partial recovery reconciles existing scores and does not retry the same match within a run' do
    owner = Apa::User.create!(email_address: 'partial-recovery@example.test', password: 'example-passphrase',
                              role: :admin)
    session = Apa::HistorySession.create!(owner: owner, external_id: '1', name: 'Fall', year: 2026)
    home = Apa::HistoryTeam.create!(owner: owner, session: session, external_id: '2', name: 'Home')
    away = Apa::HistoryTeam.create!(owner: owner, session: session, external_id: '3', name: 'Away')
    imported_at = 2.days.ago.change(usec: 0)
    match = Apa::HistoryTeamMatch.create!(session: session, home_team: home, away_team: away, external_id: '4',
                                          starts_at: 3.days.ago, scores_imported_at: imported_at)
    members = [home, away].each_with_index.map do |team, i|
      player = Apa::HistoryPlayer.create!(owner: owner, alias_external_id: "a#{i}", name: "Player #{i}")
      Apa::HistoryMembership.create!(team: team, player: player, external_id: "p#{i}")
    end
    existing = Apa::HistoryPlayerMatch.create!(team_match: match, position: 1, home_membership: members[0],
                                               away_membership: members[1], home_skill_level: 3, away_skill_level: 3, home_racks: 2, away_racks: 0, home_points: 3, away_points: 0, winner_side: 'home')
    rosters = %w[home away].each_with_index.to_h do |side, i|
      [side, [{ external_id: "p#{i}", alias_external_id: "a#{i}", name: "Player #{i}" }]]
    end
    scores = [1, 2].flat_map do |position|
      [0, 1].map do |i|
        { match_position: position, player_external_id: "p#{i}", opponent_external_id: "p#{1 - i}", skill_level: 3,
          racks_won: i == 1 ? 2 : 0, points: i == 1 ? 3 : 0, won: i == 1 }
      end
    end
    connection = Object.new
    connection.define_singleton_method(:fetch_historical_match) { |**| { rosters: rosters, scores: scores } }
    service = Apa::HistoryMatchImport.new(owner: owner, connection: connection)
    started = 1.second.ago
    result = service.call(token: 'test', partial_only: true, retry_started_at: started)
    assert_equal 1, result[:recovered_positions]
    assert_equal 0, existing.reload.home_points
    assert_equal 3, existing.away_points
    assert_equal 'away', existing.winner_side
    assert_equal imported_at, match.reload.scores_imported_at
    assert_equal 2, Apa::HistoryPlayerMatch.where(team_match: match).count
    assert_equal 0, service.call(token: 'test', partial_only: true, retry_started_at: started)[:requests]
    match.update!(scores_attempted_at: 8.days.ago)
    assert_equal 1, service.call(token: 'test')[:requests]
    assert_equal 2, Apa::HistoryPlayerMatch.where(team_match: match).count
    assert_equal 0, service.call(token: 'test')[:requests]
  end
  test 'targeted partial interruption clears attempt and preserves imported history' do
    owner = Apa::User.create!(email_address: 'targeted-recovery@example.test', password: 'example-passphrase',
                              role: :admin)
    session = Apa::HistorySession.create!(owner: owner, external_id: '1', name: 'Fall', year: 2026)
    home = Apa::HistoryTeam.create!(owner: owner, session: session, external_id: '2', name: 'Home')
    away = Apa::HistoryTeam.create!(owner: owner, session: session, external_id: '3', name: 'Away')
    imported_at = 2.days.ago.change(usec: 0)
    match = Apa::HistoryTeamMatch.create!(session: session, home_team: home, away_team: away, external_id: '4',
                                          starts_at: 3.days.ago, scores_imported_at: imported_at)
    connection = Object.new
    connection.define_singleton_method(:fetch_historical_match) { |**| raise Apa::TemporaryConnection::Unavailable, 'Interrupted' }
    service = Apa::HistoryMatchImport.new(owner: owner, connection: connection)
    assert_equal 'interrupted', service.call(token: 'test', match_external_id: '4')[:status]
    assert_nil match.reload.scores_attempted_at
    assert_equal imported_at, match.scores_imported_at
    assert_equal 1, service.call(token: 'test', partial_only: true, retry_started_at: 1.minute.ago)[:requests]
  end
  test 'focused import deduplicates shared matches and excludes unrelated teams and other owners' do
    owner, other = %w[focused-owner focused-other].map do |name|
      Apa::User.create!(email_address: "#{name}@example.test", password: 'example-passphrase', role: :admin)
    end
    sessions = [owner, other].map { |user| Apa::HistorySession.create!(owner: user, external_id: '10', name: 'Fall', year: 2026) }
    teams = sessions.map do |session|
      (1..4).map { |id| Apa::HistoryTeam.create!(owner: session.owner, session: session, external_id: id.to_s, name: "Team #{id}") }
    end
    [owner, other].each_with_index do |user, i|
      player = Apa::HistoryPlayer.create!(owner: user, alias_external_id: '123', name: 'Same name')
      teams[i].first(2).each { |team| Apa::HistoryMembership.create!(team: team, player: player, external_id: '30') }
      Apa::LeagueSnapshot.create!(owner: user, synced_at: Time.current,
                                  teams: [{ 'players' => [{ 'alias_external_id' => '123' }] }])
    end
    shared = Apa::HistoryTeamMatch.create!(session: sessions[0], home_team: teams[0][0], away_team: teams[0][1],
                                           external_id: '50', starts_at: 2.days.ago)
    unrelated = Apa::HistoryTeamMatch.create!(session: sessions[0], home_team: teams[0][2], away_team: teams[0][3],
                                              external_id: '51', starts_at: 2.days.ago)
    foreign = Apa::HistoryTeamMatch.create!(session: sessions[1], home_team: teams[1][0], away_team: teams[1][1],
                                            external_id: '50', starts_at: 2.days.ago)
    calls = []
    connection = Object.new
    connection.define_singleton_method(:fetch_historical_match) do |match_id:, **|
      calls << match_id
      { deferred: true }
    end
    service = Apa::HistoryMatchImport.new(owner: owner, connection: connection)
    started = 1.second.ago
    result = service.call(token: 'test', focused: true, retry_started_at: started)
    assert_equal ['50'], calls
    assert_equal 1, result[:deferred_matches]
    assert_equal 0, result[:failures]
    assert shared.reload.scores_attempted_at
    assert_nil shared.scores_imported_at
    assert_nil unrelated.reload.scores_attempted_at
    assert_nil foreign.reload.scores_attempted_at
    assert_equal 0, service.call(token: 'test', focused: true, retry_started_at: started)[:requests]
  end
end
