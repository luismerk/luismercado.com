require 'test_helper'
require 'minitest/mock'

class ApaLeagueSnapshotsTest < ActionDispatch::IntegrationTest
  setup do
    @admin = Apa::User.create!(email_address: 'sync-admin@example.test', password: 'example-passphrase', role: :admin)
    @member = Apa::User.create!(email_address: 'sync-member@example.test', password: 'example-passphrase')
    @previous_env = %w[APA_MANUAL_SYNC_ENABLED APA_TEMPORARY_CONNECTION_ENABLED APA_TEMPORARY_ROSTER_ENABLED
                       APA_SCHEDULE_SYNC_ENABLED APA_OPPONENT_SYNC_ENABLED APA_REFRESH_ENABLED APA_REFRESH_TOKEN APA_API_OWNER_EMAIL].to_h do |key|
      [key, ENV.fetch(key, nil)]
    end
    @previous_env.each_key { |key| ENV[key] = 'true' }
    ENV['APA_SCHEDULE_SYNC_ENABLED'] = 'false'
    ENV['APA_OPPONENT_SYNC_ENABLED'] = 'false'
    ENV.delete('APA_REFRESH_ENABLED')
    ENV.delete('APA_REFRESH_TOKEN')
    ENV.delete('APA_API_OWNER_EMAIL')
    @opponent_failure = false
    @requests = []
    @schedule_time = '2027-01-06T19:00:00-05:00'
    @schedule_failure = false
    @schedule_results = nil
    @match_counts = { matchesPlayed: 10, matchesWon: 7 }
    @token = 'synthetic-token'
    @teams = [{ id: 12, name: 'Example Team', division: { type: 'EIGHT' } },
              { id: 13, name: 'Another Team', division: { type: 'EIGHT' } },
              { id: 99, name: 'Nine Ball', division: { type: 'NINE' } }]
    @service = Apa::TemporaryConnection.new(transport: lambda { |request|
      assert_equal @token, request['Authorization']
      operation = JSON.parse(request.body).sole
      @requests << operation['operationName']
      if operation['operationName'] == 'CaptainOwnTeams'
        [200, JSON.generate(data: { viewer: { __typename: 'Member', teams: @teams } })]
      elsif %w[CaptainOwnTeamRoster CaptainOwnTeamRosterStatistics].include?(operation['operationName'])
        id = operation.fetch('variables').fetch('id')
        next [403, 'private error'] if id == 50 && @opponent_failure

        team = if id == 50
                 { id: 50, name: 'Opponent', division: { type: 'EIGHT' } }
               else
                 @teams.find do |entry|
                   entry[:id] == id
                 end
               end
        assert_equal 'EIGHT', team.fetch(:division).fetch(:type)
        row = { displayName: 'Example Player', skillLevel: 4 }
        if operation['operationName'] == 'CaptainOwnTeamRosterStatistics'
          assert_includes operation.fetch('query'), 'matchesPlayed matchesWon'
          assert_not_includes operation.fetch('query'), 'memberNumber'
          row.merge!(@match_counts)
        end
        [200, JSON.generate(data: { team: team.merge(roster: [row]) })]
      elsif operation['operationName'] == 'CaptainOwnTeamSchedule'
        id = operation.fetch('variables').fetch('id')
        assert_includes [12, 13], id
        if @schedule_failure
          [429, 'private error']
        else
          [200, JSON.generate(data: { team: { id: id, matches: [
                                { id: id * 100, week: 1, startTime: @schedule_time, status: @schedule_results ? 'COMPLETED' : 'UNPLAYED',
                                  home: { id: id, name: 'Our Team' }, away: { id: 50, name: 'Opponent' },
                                  location: { name: 'Pool Hall' }, isScored: !@schedule_results.nil?, results: @schedule_results }
                              ] } })]
        end
      else
        flunk 'Unexpected provider operation'
      end
    })
    host! ENV.fetch('APA_HOST')
  end

  teardown do
    @previous_env.each { |key, value| ENV[key] = value }
  end

  def sign_in(user)
    post '/login', params: { email_address: user.email_address, password: 'example-passphrase' },
                   headers: { 'REMOTE_ADDR' => "192.0.2.#{(user.id % 250) + 1}" }
    assert_response :see_other
  end

  def sync(service = @service, parameters = { confirmed: true, temporary_token: @token })
    Apa::TemporaryConnection.stub(:new, service) do
      post '/api/league-snapshot', params: parameters, as: :json
    end
  end

  test 'explicit sync saves only own 8-ball rosters and reads without contacting APA' do
    sign_in(@admin)
    get '/api/league-snapshot'
    assert_response :success
    assert_empty response.parsed_body.fetch('teams')
    assert_empty @requests

    sync
    assert_response :success
    assert_equal %w[CaptainOwnTeams CaptainOwnTeamRoster CaptainOwnTeamRoster], @requests
    assert_equal(%w[12 13], response.parsed_body.fetch('teams').map { |team| team.fetch('external_id') })
    assert_not_includes response.body, @token
    assert_not_includes response.headers['Set-Cookie'].to_s, @token
    assert_equal 1, Apa::LeagueSnapshot.where(owner: @admin).count
    assert_equal %w[name skill_level], @admin.reload.league_snapshot.teams.first.fetch('players').first.keys.sort
    assert_not_includes @admin.league_snapshot.teams.to_json, @token
    observation = @admin.league_sync_observations.sole
    assert_equal @admin.league_snapshot.teams, observation.teams
    assert_not_includes observation.teams.to_json, @token
    assert_empty @member.league_sync_observations

    @requests.clear
    get '/api/league-snapshot'
    assert_response :success
    assert_empty @requests
    assert_includes response.headers['Cache-Control'], 'no-store'
    assert_equal 2, response.parsed_body.fetch('teams').length

    delete '/logout'
    sign_in(@admin)
    get '/api/league-snapshot'
    assert_response :success
    assert_equal 2, response.parsed_body.fetch('teams').length
    assert_empty @requests
  end

  test 'managed authorization is owner bound and does not replace manual authorization' do
    ENV.update('APA_REFRESH_ENABLED' => 'true', 'APA_REFRESH_TOKEN' => 'synthetic-refresh',
               'APA_API_OWNER_EMAIL' => @admin.email_address)
    sign_in(@admin)
    get '/api/league-snapshot'
    assert_equal true, response.parsed_body.fetch('managed_sync_available')
    assert_empty @requests

    managed_service = Apa::TemporaryConnection.new(token_manager: Apa::ManagedAccessToken.new,
                                                   transport: lambda { |request|
                                                     operation = JSON.parse(request.body).sole
                                                     if operation['operationName'] == 'GenerateAccessTokenMutation'
                                                       assert_nil request['Authorization']
                                                       [200,
                                                        JSON.generate(data: { generateAccessToken: { accessToken: @token } })]
                                                     else
                                                       @service.instance_variable_get(:@transport).call(request)
                                                     end
                                                   })
    sync(managed_service, { confirmed: true, managed_authorization: true })
    assert_response :success
    assert_equal 3, @requests.size
    assert_not_includes response.body, 'synthetic-refresh'
    assert_not_includes response.body, @token

    sync(@service, { confirmed: true, managed_authorization: true, temporary_token: @token })
    assert_response :unprocessable_entity
    ENV['APA_API_OWNER_EMAIL'] = 'different-admin@example.test'
    sync(@service, { confirmed: true, managed_authorization: true })
    assert_response :unprocessable_entity
    sync
    assert_response :success
  end

  test 'optional player statistics sync stores own roster counts and preserves them on a roster-only sync' do
    sign_in(@admin)
    sync(@service, { confirmed: true, temporary_token: @token, include_player_stats: true })
    assert_response :success
    assert_equal %w[CaptainOwnTeams CaptainOwnTeamRosterStatistics CaptainOwnTeamRosterStatistics], @requests
    team = response.parsed_body.fetch('teams').first
    stats = team.fetch('player_statistics')
    assert_equal({ 'name' => 'Example Player', 'skill_level' => 4, 'matches_played' => 10, 'matches_won' => 7 },
                 stats.fetch('players').sole)
    assert_equal team.fetch('last_seen_at'), stats.fetch('synced_at')
    assert_equal %w[name skill_level], team.fetch('players').sole.keys.sort
    assert_not_includes @admin.reload.league_snapshot.teams.to_json, @token
    @requests.clear
    get '/api/league-snapshot'
    assert_response :success
    assert_equal stats, response.parsed_body.fetch('teams').first.fetch('player_statistics')
    assert_empty @requests
    travel 1.minute do
      sync
      assert_response :success
      assert_equal %w[CaptainOwnTeams CaptainOwnTeamRoster CaptainOwnTeamRoster], @requests
      team = response.parsed_body.fetch('teams').first
      assert_equal stats, team.fetch('player_statistics')
      assert_not_equal stats.fetch('synced_at'), team.fetch('last_seen_at')
      observations = @admin.league_sync_observations.order(:synced_at).to_a
      assert_equal 2, observations.size
      assert_equal stats, observations.first.teams.first.fetch('player_statistics')
      assert_not observations.last.teams.first.key?('player_statistics')
    end
  end

  test 'unknown and zero counts are distinct and invalid statistics do not overwrite stored data' do
    sign_in(@admin)
    params = { confirmed: true, temporary_token: @token, include_player_stats: true }
    @match_counts = { matchesPlayed: nil, matchesWon: nil }
    sync(@service, params)
    assert_response :success
    player = response.parsed_body.fetch('teams').first.fetch('player_statistics').fetch('players').sole
    assert_nil player.fetch('matches_played')
    assert_nil player.fetch('matches_won')
    @match_counts = { matchesPlayed: 0, matchesWon: 0 }
    sync(@service, params)
    assert_response :success
    player = response.parsed_body.fetch('teams').first.fetch('player_statistics').fetch('players').sole
    assert_equal 0, player.fetch('matches_played')
    assert_equal 0, player.fetch('matches_won')
    previous = @admin.reload.league_snapshot.attributes
    [{ matchesPlayed: 2, matchesWon: 3 }, { matchesPlayed: 2 }].each do |counts|
      @match_counts = counts
      sync(@service, params)
      assert_response :bad_gateway
      assert_equal previous, @admin.league_snapshot.reload.attributes
    end
  end

  test 'repeat sync upserts by external id and retains previously observed teams with labels' do
    sign_in(@admin)
    sync
    assert_response :success
    travel 1.minute do
      @teams.reject! { |team| team[:id] == 13 }
      @teams.first[:name] = 'Renamed Team'
      sync
      assert_response :success
      teams = response.parsed_body.fetch('teams')
      assert_equal 2, teams.length
      assert_equal 'Renamed Team', teams.find { |team| team['external_id'] == '12' }['name']
      assert_equal false, teams.find { |team| team['external_id'] == '13' }['in_latest_sync']
      assert_equal 1, Apa::LeagueSnapshot.where(owner: @admin).count
      observations = @admin.league_sync_observations.order(:synced_at).to_a
      assert_equal 2, observations.size
      assert_equal(%w[12 13], observations.first.teams.map { |row| row.fetch('external_id') })
      assert_equal(['12'], observations.last.teams.map { |row| row.fetch('external_id') })
      assert_equal 'Example Team', observations.first.teams.first.fetch('name')
    end
  end

  test 'prediction dataset excludes archived roster entries without removing history' do
    sign_in(@admin)
    sync
    @teams.reject! { |team| team[:id] == 13 }
    travel 1.minute do
      sync
      @requests.clear
      get '/api/prediction-dataset'
      assert_response :success
      assert_equal(['12'], response.parsed_body.fetch('roster').map { |team| team.fetch('external_id') })
      assert_equal 2, @admin.reload.league_snapshot.teams.size
      assert_empty @requests
    end
  end

  test 'failed roster sync leaves previous complete snapshot untouched' do
    sign_in(@admin)
    sync
    assert_response :success
    previous = @admin.reload.league_snapshot.attributes
    failed = Apa::TemporaryConnection.new(transport: lambda { |request|
      operation = JSON.parse(request.body).sole['operationName']
      if operation == 'CaptainOwnTeams'
        [200, JSON.generate(data: { viewer: { __typename: 'Member', teams: @teams } })]
      else
        [429, 'private error']
      end
    })
    sync(failed)
    assert_response :too_many_requests
    assert_equal previous, @admin.league_snapshot.reload.attributes
    assert_not_includes response.body, 'private error'
    assert_equal 1, @admin.league_sync_observations.count
  end

  test 'schedule sync defaults on, updates matches and preserves data on failure' do
    ENV.delete('APA_SCHEDULE_SYNC_ENABLED')
    sign_in(@admin)
    sync
    assert_response :success
    assert_equal 2, @requests.count('CaptainOwnTeamSchedule')
    schedule = @admin.reload.league_snapshot.teams.first.fetch('schedule')
    assert_equal '1200', schedule.fetch('matches').sole.fetch('external_id')
    @schedule_time = '2027-01-07T19:00:00-05:00'
    sync
    assert_response :success
    updated = @admin.reload.league_snapshot.teams.first.fetch('schedule')
    assert_equal @schedule_time, updated.fetch('matches').sole.fetch('starts_at')
    @schedule_failure = true
    sync
    assert_response :success
    assert_equal updated, @admin.reload.league_snapshot.teams.first.fetch('schedule')
    @requests.clear
    get '/api/league-snapshot'
    assert_response :success
    assert_empty @requests
    assert_equal updated, response.parsed_body.fetch('teams').first.fetch('schedule')
  end

  test 'next opponent scouting is deduplicated, persisted and optional on failure' do
    ENV['APA_SCHEDULE_SYNC_ENABLED'] = 'true'
    ENV['APA_OPPONENT_SYNC_ENABLED'] = 'true'
    travel_to Time.iso8601('2027-01-01T12:00:00Z') do
      sign_in(@admin)
      sync
      assert_response :success
      assert_equal 1, @requests.count('CaptainOwnTeamRosterStatistics')
      teams = response.parsed_body.fetch('teams')
      assert_equal(%w[12 13], teams.map { |team| team.fetch('external_id') })
      scouting = teams.first.fetch('opponent_rosters').fetch('50')
      assert_equal 7, scouting.fetch('player_statistics').sole.fetch('matches_won')
      assert_equal scouting, teams.last.fetch('opponent_rosters').fetch('50')
      @opponent_failure = true
      sync
      assert_response :success
      updated = response.parsed_body.fetch('teams').first.dig('opponent_rosters', '50')
      assert_equal scouting.fetch('players'), updated.fetch('players')
      assert_equal scouting.fetch('synced_at'), updated.fetch('synced_at')
      assert_equal 'access_rejected', updated.fetch('sync_status')
      delete '/logout'
      sign_in(@member)
      get '/api/league-snapshot'
      assert_empty response.parsed_body.fetch('teams')
    end
  end

  test 'schedule scores preserve zero and distinguish incomplete results' do
    ENV['APA_SCHEDULE_SYNC_ENABLED'] = 'true'
    sign_in(@admin)
    @schedule_results = [{ homeAway: 'HOME', points: { total: 15 } }, { homeAway: 'AWAY', points: { total: 0 } }]
    sync
    assert_response :success
    assert_equal({ 'home' => 15, 'away' => 0 },
                 @admin.reload.league_snapshot.teams.first.dig('schedule', 'matches', 0, 'scores'))
    @schedule_results = [{ homeAway: 'HOME', points: { total: 15 } }]
    sync
    assert_response :success
    assert_nil @admin.reload.league_snapshot.teams.first.dig('schedule', 'matches', 0, 'scores')
  end

  test 'authorization, opt-in, and fresh explicit token are required' do
    get '/api/league-snapshot'
    assert_response :unauthorized
    sign_in(@member)
    sync
    assert_response :forbidden
    sign_in(@admin)
    sync(@service, { confirmed: true })
    assert_response :unprocessable_entity
    sync(@service, { confirmed: true, temporary_token: @token, include_player_stats: 'true' })
    assert_response :unprocessable_entity
    ENV['APA_MANUAL_SYNC_ENABLED'] = 'false'
    sync
    assert_response :service_unavailable
    assert_empty @requests
    assert_equal 0, Apa::LeagueSnapshot.where(owner: @admin).count
  end

  test 'snapshot is isolated by dashboard owner and legacy live endpoints are disabled while syncing' do
    sign_in(@admin)
    sync
    assert_response :success
    post '/api/temporary-connection', params: { confirmed: true, temporary_token: @token }, as: :json
    assert_response :not_found
    post '/api/connected-teams', params: {}, as: :json
    assert_response :not_found
    delete '/logout'
    sign_in(@member)
    @requests.clear
    get '/api/league-snapshot'
    assert_response :success
    assert_empty @requests
    assert_empty response.parsed_body.fetch('teams')
    assert_equal false, response.parsed_body['sync_available']
    host! 'luismercado.com'
    get '/api/league-snapshot'
    assert_response :not_found
  end
  test 'history batches receive and reuse server timestamps without a browser clock' do
    sign_in(@admin)
    base = { confirmed: true, temporary_token: @token, history_only: true }
    service = Apa::ManualHistorySync.new(owner: @admin)
    received = []
    handler = lambda { |**args|
      received << args
      {}
    }
    # Minitest treats callable stub values as factories; return the service explicitly.
    Apa::ManualHistorySync.stub(:new, ->(**) { service }) do
      service.stub(:call, handler) do
        sync(@service, base)
        assert_response :success
        started = response.parsed_body.fetch('sync_started_at')
        assert_equal received.last[:sync_started_at].iso8601(6), started
        travel 1.minute do
          sync(@service, base.merge(sync_started_at: started))
          assert_response :success
          assert_equal started, response.parsed_body.fetch('sync_started_at')
        end
        sync(@service, base.merge(retry_unresolved: true, partial_only: true))
        assert_response :success
        assert_equal received.last[:retry_started_at].iso8601(6), response.parsed_body.fetch('retry_started_at')
        assert received.last[:partial_only]
        sync(@service, base.merge(sync_started_at: 3.hours.ago.iso8601))
        assert_response :unprocessable_entity
        sync(@service, base.merge(sync_started_at: 1.minute.from_now.iso8601))
        assert_response :unprocessable_entity
      end
    end
  end
  test 'managed history uses server timestamps without a temporary token' do
    ENV.update('APA_REFRESH_ENABLED' => 'true', 'APA_REFRESH_TOKEN' => 'synthetic-refresh',
               'APA_API_OWNER_EMAIL' => @admin.email_address)
    sign_in(@admin)
    base = { confirmed: true, managed_authorization: true, history_only: true }
    service = Apa::ManualHistorySync.new(owner: @admin)
    received = []
    handler = lambda { |**args|
      received << args
      {}
    }
    # Minitest treats callable stub values as factories; return the service explicitly.
    Apa::ManualHistorySync.stub(:new, ->(**) { service }) do
      service.stub(:call, handler) do
        sync(@service, base)
        assert_response :success
        started = response.parsed_body.fetch('sync_started_at')
        assert_nil received.last[:token]
        assert_equal received.last[:sync_started_at].iso8601(6), started
        travel 1.minute do
          sync(@service, base.merge(sync_started_at: started))
          assert_response :success
          assert_nil received.last[:token]
          assert_equal started, response.parsed_body.fetch('sync_started_at')
        end
      end
    end
  end
end
