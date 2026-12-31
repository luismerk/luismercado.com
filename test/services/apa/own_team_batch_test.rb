require 'test_helper'

class ApaOwnTeamBatchTest < ActiveSupport::TestCase
  setup do
    @service = Apa::Integration::OwnTeamBatch.new
  end

  def player(**overrides)
    { player_key: 'p1', name: 'Sample Player', skill_level: 4, matches_played: 5, matches_won: 3 }.merge(overrides)
  end

  def session(**overrides)
    { team_key: 't1', session_key: 's1', name: 'Sample Team', year: 2026, season: 'fall', role: 'captain',
      players: [player], result: { session_points: 10, matches_played: 3, matches_won: 2, matches_tied: 0, division_rank: nil } }.merge(overrides)
  end

  def history(**overrides)
    { player_key: 'p1', period_key: 'prior', year: 2024, season: 'spring', skill_level: 3, matches_played: 10,
      matches_won: 6 }.merge(overrides)
  end

  def call(sessions: [session], player_history: [history], membership_scope: [%w[t1 s1]])
    @service.call(sessions: sessions, player_history: player_history, membership_scope: membership_scope)
  end

  test 'current and historical captain and member teams retain separate sessions and shared player history' do
    rows = [session, session(team_key: 't2', session_key: 's2', role: 'member', year: 2025,
                             players: [player(skill_level: 3), player(player_key: 'p2')]), session(session_key: 's3', year: 2024, players: [])]
    args = { sessions: rows, membership_scope: [%w[t1 s1], %w[t2 s2], %w[t1 s3]] }
    result = call(**args)
    assert_equal(%w[captain member captain], result[:sessions].map { |row| row[:role] })
    assert_equal(%w[p1 p2], result[:sessions][1][:players].map { |p| p[:player_key] })
    assert_equal 60.0, result[:sessions][0][:players][0][:win_rate]
    assert_equal 2, result[:sessions][0][:players][0][:matches_lost]
    assert_equal 66.7, result[:sessions][0][:result][:win_rate]
    assert_equal 2024, result[:player_history][0][:year]
    assert_equal result, call(**args)
    assert_not rows[0][:players][0].key?(:win_rate)
  end

  test 'unknown and zero stay distinct and win rate is undefined with no matches' do
    rows = [session(players: [player(matches_played: nil, matches_won: nil, skill_level: nil),
                              player(player_key: 'p2', matches_played: 0, matches_won: 0), player(player_key: 'p3', matches_won: 0)])]
    players = call(sessions: rows)[:sessions][0][:players]
    assert_nil players[0][:matches_played]
    assert_nil players[0][:win_rate]
    assert_nil players[0][:matches_lost]
    assert_equal 0, players[1][:matches_played]
    assert_nil players[1][:win_rate]
    assert_equal 0, players[1][:matches_lost]
    assert_equal 0.0, players[2][:win_rate]
  end

  test 'rejects unrelated team sessions and unrelated player history' do
    invalid = Apa::Integration::OwnTeamBatch::Invalid
    assert_raises(invalid) { call(sessions: [session, session(session_key: 'other')]) }
    assert_raises(invalid) { call(player_history: [history(player_key: 'unrelated')]) }
    assert_raises(invalid) { call(membership_scope: []) }
  end

  test 'rejects duplicates, impossible counts, non-normalized fields and unrelated identities' do
    invalid = Apa::Integration::OwnTeamBatch::Invalid
    [
      { sessions: [session, session] },
      { sessions: [session(players: [player, player])] },
      { player_history: [history, history] },
      { membership_scope: [%w[t1 s1], %w[t1 s1]] },
      { sessions: [session(players: [player(matches_won: 6)])] },
      { sessions: [session(players: [player(matches_won: nil)])] },
      { sessions: [session(players: [player(skill_level: 8)])] },
      { sessions: [session(result: session[:result].merge(matches_tied: 2))] },
      { sessions: [session(role: 'admin')] },
      { sessions: [session(season: 'winter')] },
      { player_history: [history(opponent_key: 'private')] },
      { sessions: [session(raw_payload: {})] },
      { sessions: Array.new(501) { session } }
    ].each { |args| assert_raises(invalid) { call(**args) } }
  end

  test 'empty batch means unavailable or empty source, never deletion' do
    assert_equal({ sessions: [], player_history: [] }, call(sessions: [], player_history: [], membership_scope: []))
  end
end
