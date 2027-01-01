require 'json'
require 'net/http'
require 'openssl'
require 'timeout'

module Apa
  # Experimental, bounded read-only connection. No session management or token storage.
  class TemporaryConnection
    class Error < StandardError; end
    class InvalidToken < Error; end
    class RejectedToken < Error; end
    class ExpiredToken < RejectedToken; end
    class AuthenticationRequired < RejectedToken; end
    class Throttled < Error; end
    class Unavailable < Error; end
    class UnexpectedResponse < Error; end
    class Disabled < Error; end
    class ForbiddenTeam < Error; end

    HOST = 'gql.poolplayers.com'.freeze
    PATH = '/graphql'.freeze
    MAX_TOKEN_BYTES = 8192
    MAX_RESPONSE_BYTES = 65_536
    MAX_TEAMS = 100
    QUERY = <<~GRAPHQL.freeze
      query CaptainOwnTeams {
        viewer {
          __typename
          ... on Member {
            teams {
              id
              name
              division { id type session { id } }
            }
          }
        }
      }
    GRAPHQL

    ROSTER_QUERY = <<~GRAPHQL.freeze
      query CaptainOwnTeamRoster($id: Int!) {
        team(id: $id) {
          id
          name
          division { type }
          roster { id alias { id } displayName skillLevel }
        }
      }
    GRAPHQL

    # Community-reported fields, requested only on explicit experimental sync.
    # No member identifiers or unrelated player data.
    ROSTER_STATS_QUERY = <<~GRAPHQL.freeze
      query CaptainOwnTeamRosterStatistics($id: Int!) {
        team(id: $id) {
          id
          name
          division { type }
          roster { id alias { id } displayName skillLevel matchesPlayed matchesWon }
        }
      }
    GRAPHQL

    SCHEDULE_QUERY = <<~GRAPHQL.freeze
      query CaptainOwnTeamSchedule($id: Int!) {
        team(id: $id) {
          id
          matches {
            id week startTime status isScored
            home { id name }
            away { id name }
            location { name }
            results { homeAway points { total } }
          }
        }
      }
    GRAPHQL

    def fetch_own_team_schedules(token:)
      fetch_teams(token: token).select { |team| team[:format] == 'EIGHT' }.to_h do |team|
        id = team.fetch(:external_id)
        unless id.match?(/\A[1-9][0-9]{0,9}\z/) && id.to_i <= 2_147_483_647
          raise UnexpectedResponse, 'Invalid APA team identifier.'
        end

        data = request_data(token: token, operation_name: 'CaptainOwnTeamSchedule', query: SCHEDULE_QUERY,
                            variables: { id: id.to_i })
        result = data.is_a?(Hash) && data['team']
        unless result.is_a?(Hash) && result['id'].to_s == id
          raise UnexpectedResponse, 'APA did not return the selected team schedule.'
        end

        [id, ScheduleProjection.call(result['matches'], team_id: id)]
      end
    end

    # Only scout opponents from schedules retrieved with the same credential.
    # Limit the first iteration to the next scheduled opponent per own team.
    # Prioritize missing rosters, then oldest observations, with upcoming dates as tie-breakers.
    def self.scheduled_opponent_candidates(schedules, retained: {}, now: Time.current)
      schedules.flat_map do |own_id, matches|
        matches.filter_map do |match|
          unless match[:starts_at] && Time.iso8601(match[:starts_at]) >= now && match[:status] != 'COMPLETED' && match[:scored] != true
            next
          end

          next if [match[:home], match[:away]].compact.any? { |side| side[:name].to_s.strip.casecmp?('bye') }

          opponent = [match[:home], match[:away]].compact.find { |side| side[:external_id] != own_id }
          unless opponent && opponent[:external_id].match?(/\A[1-9][0-9]{0,9}\z/) && opponent[:external_id].to_i <= 2_147_483_647
            next
          end

          [opponent, Time.iso8601(match[:starts_at])]
        end
      end.sort_by { |_, date| date }.uniq { |opponent, _| opponent[:external_id] }.sort_by do |opponent, date|
        previous = retained.fetch(opponent[:external_id], {})
        attempted = begin
          Time.iso8601(previous['attempted_at'].to_s)
        rescue StandardError
          Time.at(0)
        end
        [previous['players'].present? ? 1 : 0, attempted, date]
      end.map(&:first)
    end

    def fetch_next_opponent_rosters(token:, schedules:, retained: {})
      opponents = self.class.scheduled_opponent_candidates(schedules, retained: retained).first(4)
      deadline = Process.clock_gettime(Process::CLOCK_MONOTONIC) + 16
      opponents.each_with_object({}) do |opponent, results|
        break results if Process.clock_gettime(Process::CLOCK_MONOTONIC) >= deadline

        pair = begin
          roster = Timeout.timeout([deadline - Process.clock_gettime(Process::CLOCK_MONOTONIC), 0.01].max, Unavailable) { fetch_verified_roster(token, opponent, include_player_stats: true, alias_fallback: true).to_h }
          [opponent[:external_id],
           opponent.merge(players: roster.fetch(:players), player_statistics: roster.fetch(:player_statistics),
                          sync_status: 'complete')]
        rescue UnexpectedResponse
          begin
            roster = Timeout.timeout([deadline - Process.clock_gettime(Process::CLOCK_MONOTONIC), 0.01].max, Unavailable) { fetch_verified_roster(token, opponent, alias_fallback: true).to_h }
            [opponent[:external_id], opponent.merge(players: roster.fetch(:players), sync_status: 'roster_only')]
          rescue Error => error
            [opponent[:external_id], { sync_status: opponent_error_status(error) }]
          end
        rescue Error => e
          [opponent[:external_id], { sync_status: opponent_error_status(e) }]
        end
        results[pair.first] = pair.last
      end
    end

    MATCH_SCORES_QUERY = <<~GRAPHQL.freeze
      query CaptainMatchScores($id: Int!) {
        match(id: $id) {
          id type isFinalized isScored
          home { id }
          away { id }
          results {
            homeAway
            scores {
              id player { id }
              matchPositionNumber skillLevel eightBallWins winLoss
              matchForfeited doublesMatch incompleteMatch eightBallMatchPointsEarned
            }
          }
        }
      }
    GRAPHQL

    MATCH_IDENTITIES_QUERY = MATCH_SCORES_QUERY.sub('home { id }', 'home { id roster { id alias { id } } }').sub(
      'away { id }', 'away { id roster { id alias { id } } }'
    ).freeze

    def self.match_player_aliases(match)
      pairs = %w[home away].flat_map do |side|
        team = match[side]
        next [] unless team.is_a?(Hash) && team['roster'].is_a?(Array)

        team['roster'].filter_map do |player|
          next unless player.is_a?(Hash) && player['alias'].is_a?(Hash)

          id = player['id'].to_s
          alias_id = player['alias']['id'].to_s
          next unless id.match?(/\A[1-9][0-9]{0,19}\z/) && alias_id.match?(/\A[1-9][0-9]{0,19}\z/)

          [id, alias_id]
        end
      end
      pairs.group_by(&:first).filter_map do |id, rows|
        aliases = rows.map(&:last).uniq
        [id, aliases.first] if aliases.one?
      end.to_h
    end

    # Only consume schedules fetched with the same credential during manual sync.
    # Schedule flags can be missing or inconsistent; detail projection remains authoritative.
    def self.match_history_candidate?(match)
      return true if match[:scored] == true || match[:status] == 'COMPLETED' || match[:scores].present?

      match[:starts_at].present? && Time.iso8601(match[:starts_at]) < Time.current
    rescue ArgumentError, TypeError
      false
    end

    # The caller supplies a persisted, membership-discovered schedule match.
    def fetch_historical_match(token:, match_id:, home_team_id:, away_team_id:)
      id = history_query_id(match_id)
      query = MATCH_IDENTITIES_QUERY.gsub('roster { id alias { id } }', 'roster { id displayName alias { id } }').sub(
        'player { id }', 'player { id displayName alias { id } }'
      )
      data = request_data(token: token, operation_name: 'CaptainMatchScores', query: query, variables: { id: id })
      match = data['match']
      unless match.is_a?(Hash) && match['id'].to_s == id.to_s && match['type'] == 'EIGHT' && match.dig('home',
                                                                                                       'id').to_s == home_team_id.to_s && match.dig(
                                                                                                         'away', 'id'
                                                                                                       ).to_s == away_team_id.to_s
        raise UnexpectedResponse, 'Conflicting historical match teams.'
      end
      return { deferred: true } if match['isFinalized'] == false || match['isScored'] == false

      scores = MatchScoreProjection.call(match, match_id: id, team_id: home_team_id)
      raise UnexpectedResponse, MatchScoreProjection.empty_score_reason(match) if scores.empty?
      rosters = %w[home away].to_h do |side|
        rows = match.dig(side, 'roster')
        raise UnexpectedResponse, 'Missing historical roster.' unless rows.is_a?(Array)

        score_rows = match['results'].find { |result| result['homeAway'].to_s.downcase == side }.fetch('scores')
        scored_ids = scores.map { |score| score[:external_id] }
        rows += score_rows.filter_map { |score| score['player'] if scored_ids.include?(score['id'].to_s) }
        identities = rows.filter_map do |row|
          next unless row.is_a?(Hash)

          player_id = row['id'].to_s
          alias_id = row.dig('alias', 'id').to_s
          name = row['displayName']
          next unless [player_id, alias_id].all? { |value| value.match?(/\A[1-9][0-9]{0,19}\z/) }
          next unless name.is_a?(String) && name.present?

          { external_id: player_id, alias_external_id: alias_id, name: name }
        end
        [side, identities.group_by { |row| row[:external_id] }.map do |_, candidates|
          unless candidates.map { |row| row[:alias_external_id] }.uniq.one?
            raise UnexpectedResponse, 'Conflicting historical player identity.'
          end

          candidates.last
        end]
      end
      { scores: scores, rosters: rosters }
    end

    def fetch_finalized_match_scores(token:, schedules:, time_budget: 30)
      deadline = Process.clock_gettime(Process::CLOCK_MONOTONIC) + time_budget
      candidates = schedules.flat_map do |team_id, matches|
        matches.filter_map do |match|
          id = match[:external_id].to_s
          next unless self.class.match_history_candidate?(match)
          next unless id.match?(/\A[1-9][0-9]{0,9}\z/) && id.to_i <= 2_147_483_647
          next unless [match.dig(:home, :external_id), match.dig(:away, :external_id)].include?(team_id)

          [id, team_id]
        end
      end.uniq(&:first).first(32)
      candidates.each_with_object({}) do |(id, team_id), results|
        remaining = deadline - Process.clock_gettime(Process::CLOCK_MONOTONIC)
        break results if remaining <= 0

        begin
          data = Timeout.timeout(remaining, Unavailable, 'APA match sync timed out.') do
            request_data(token: token, operation_name: 'CaptainMatchScores', query: MATCH_IDENTITIES_QUERY,
                         variables: { id: id.to_i })
          rescue UnexpectedResponse
            request_data(token: token, operation_name: 'CaptainMatchScores', query: MATCH_SCORES_QUERY,
                         variables: { id: id.to_i })
          end
          scores = MatchScoreProjection.call(data.is_a?(Hash) && data['match'], match_id: id, team_id: team_id)
          aliases = self.class.match_player_aliases(data['match'])
          results[id] = { scores: scores, status: 'complete' }
          results[id][:player_aliases] = aliases if aliases.present?
        rescue Error => e
          results[id] = { status: e.is_a?(ExpiredToken) ? 'token_expired' : opponent_error_status(e) }
          if e.is_a?(Throttled) || e.is_a?(ExpiredToken) || Process.clock_gettime(Process::CLOCK_MONOTONIC) >= deadline
            break results
          end
        end
      end
    end

    WEEKLY_SCORES_QUERY = <<~GRAPHQL.freeze
      query CaptainPlayerScores($id: Int!) {
        player(id: $id) {
          id
          scores {
            __typename
            ... on WeeklyScore {
              id skillLevel points forfeited
              opponent { skillLevel points forfeited player { id } }
              match { id }
            }
          }
        }
      }
    GRAPHQL

    # IDs come exclusively from rosters fetched during this sync.
    def fetch_weekly_scores(token:, rosters:, time_budget: 30)
      deadline = Process.clock_gettime(Process::CLOCK_MONOTONIC) + time_budget
      ids = rosters.flat_map { |roster| Array(roster[:players]).map { |player| player[:external_id] } }.compact.uniq
      ids.select do |id|
        id.to_s.match?(/\A[1-9][0-9]{0,9}\z/) && id.to_i <= 2_147_483_647
      end.first(32).each_with_object({}) do |id, results|
        remaining = deadline - Process.clock_gettime(Process::CLOCK_MONOTONIC)
        break results if remaining <= 0

        begin
          data = Timeout.timeout(remaining, Unavailable, 'APA score sync timed out.') do
            request_data(token: token, operation_name: 'CaptainPlayerScores', query: WEEKLY_SCORES_QUERY,
                         variables: { id: id.to_i })
          end
          scores = WeeklyScoreProjection.call(data.is_a?(Hash) && data['player'], player_id: id)
          results[id.to_s] = { scores: scores, status: 'complete' }
        rescue Error => e
          results[id.to_s] = { status: e.is_a?(ExpiredToken) ? 'token_expired' : opponent_error_status(e) }
          if e.is_a?(Throttled) || e.is_a?(ExpiredToken) || Process.clock_gettime(Process::CLOCK_MONOTONIC) >= deadline
            break results
          end
        end
      end
    end

    def self.roster_enabled?
      enabled? && ENV.fetch('APA_TEMPORARY_ROSTER_ENABLED', 'false') == 'true'
    end

    def self.enabled?
      ENV.fetch('APA_TEMPORARY_CONNECTION_ENABLED', 'true') == 'true'
    end

    # Dependency injection is for isolated tests only; nowhere in the request
    # path can a caller select a URL, operation, or member. A roster team ID
    # is checked against the authenticated viewer before a second request.
    ACCESS_TOKEN_MUTATION = <<~GRAPHQL.freeze
      mutation GenerateAccessTokenMutation($refreshToken: String!) {
        generateAccessToken(refreshToken: $refreshToken) {
          accessToken
          __typename
        }
      }
    GRAPHQL

    def initialize(transport: nil, token_manager: nil)
      @transport = transport || method(:perform_request)
      @token_manager = token_manager
    end

    # Fixed authentication operation; no Authorization header or cookies.
    def generate_access_token(refresh_token:)
      unless refresh_token.is_a?(String) && refresh_token.bytesize.between?(1, MAX_TOKEN_BYTES) &&
             refresh_token.ascii_only? && refresh_token.match?(%r{\A[A-Za-z0-9._~+/-]+=*\z})
        raise InvalidToken, 'The APA refresh credential is invalid.'
      end

      data = execute_operation(operation_name: 'GenerateAccessTokenMutation', query: ACCESS_TOKEN_MUTATION,
                               variables: { refreshToken: refresh_token })
      result = data.is_a?(Hash) && data['generateAccessToken']
      access_token = result.is_a?(Hash) && result['accessToken']
      begin
        authorization_header(access_token)
      rescue InvalidToken
        raise UnexpectedResponse, 'APA did not return a valid access token.', cause: nil
      end
    end

    def fetch_teams(token:)
      normalize_teams(request_data(token: token, operation_name: 'CaptainOwnTeams', query: QUERY))
    end

    def fetch_roster(token:, team_id:)
      raise Disabled, 'Temporary APA roster preview is disabled.' unless self.class.roster_enabled?
      unless team_id.is_a?(String) && team_id.match?(/\A[1-9][0-9]{0,9}\z/) && team_id.to_i <= 2_147_483_647
        raise ForbiddenTeam, 'Choose an 8-ball team from your own team list.'
      end

      # Never request roster data based only on a client-supplied ID.
      # Verify the current viewer's membership using the exact same token first.
      matches = fetch_teams(token: token).select { |team| team[:external_id] == team_id }
      unless matches.one? && matches.first[:format] == 'EIGHT'
        raise ForbiddenTeam, 'Choose an 8-ball team from your own team list.'
      end

      fetch_verified_roster(token, matches.first)
    end

    # Only called during explicit manual sync. The viewer list, not an input ID,
    # authorizes each fixed roster query. No repeated membership lookup or retries.
    def fetch_own_8_ball_rosters(token:, include_player_stats: false)
      raise Disabled, 'APA roster access is disabled.' unless self.class.roster_enabled?

      teams = fetch_teams(token: token).select { |team| team[:format] == 'EIGHT' }
      ids = teams.map { |team| team[:external_id] }
      unless ids.uniq.length == ids.length && ids.all? do |id|
        id.match?(/\A[1-9][0-9]{0,9}\z/) && id.to_i <= 2_147_483_647
      end
        raise UnexpectedResponse, 'APA returned invalid or duplicate team identifiers.'
      end

      teams.map do |team|
        roster = fetch_verified_roster(token, team, include_player_stats: include_player_stats).to_h
        result = team.merge(players: roster.fetch(:players))
        result[:player_statistics] = roster.fetch(:player_statistics) if include_player_stats
        result
      end
    end

    # Fixed read-only probes. Return structural summaries, never credentials or raw provider errors.
    ALIAS_SESSIONS_QUERY = <<~GRAPHQL.freeze
      query CaptainAliasSessions($id: Int!) {
        alias(id: $id) { id sessions { id name year } }
      }
    GRAPHQL

    ALIAS_MEMBERSHIPS_QUERY = <<~GRAPHQL.freeze
      query CaptainAliasMemberships($id: Int!, $session: Int!) {
        alias(id: $id) {
          id
          players(session: $session, format: EIGHT, current: null, active: null) {
            id
            team { id name }
          }
        }
      }
    GRAPHQL

    # Call only for team IDs established by verified historical memberships.
    def fetch_historical_team_schedule(token:, team_id:)
      id = history_query_id(team_id)
      data = request_data(token: token, operation_name: 'CaptainOwnTeamSchedule', query: SCHEDULE_QUERY,
                          variables: { id: id })
      self.class.project_historical_team_schedule(data, team_id: id)
    end

    def self.project_historical_team_schedule(data, team_id:)
      team = data.is_a?(Hash) && data['team']
      unless team.is_a?(Hash) && team['id'].to_s == team_id.to_s && team['matches'].is_a?(Array)
        raise UnexpectedResponse, 'APA did not return the historical team schedule.'
      end

      ScheduleProjection.call(team['matches'], team_id: team_id.to_s)
    end

    def fetch_history_leagues(token:)
      data = request_data(token: token, operation_name: 'CaptainHistoryLeagues',
                          query: 'query CaptainHistoryLeagues { viewer { ... on Member { leagues { id slug } } } }')
      rows = data.dig('viewer', 'leagues')
      raise UnexpectedResponse unless rows.is_a?(Array)

      rows.map { |row| { id: history_query_id(row['id']), slug: row.fetch('slug') } }
    end

    def fetch_history_divisions(token:, league:, session_id:)
      session = history_query_id(session_id)
      data = request_data(token: token, operation_name: 'leagueDivisions',
                          query: 'query leagueDivisions($slug: String!, $session: Int) { league(slug: $slug) { id divisions(session: $session) { id type isMine session { id } } } }', variables: { slug: league[:slug], session: session })
      row = data['league']
      unless row.is_a?(Hash) && row['id'].to_s == league[:id].to_s && row['divisions'].is_a?(Array)
        raise UnexpectedResponse
      end

      row['divisions'].select do |division|
        division['type'] == 'EIGHT' && division['isMine'] == true && division.dig('session',
                                                                                  'id').to_s == session.to_s
      end.map { |division| history_query_id(division['id']) }
    end

    def fetch_history_division_teams(token:, division_id:)
      id = history_query_id(division_id)
      data = request_data(token: token, operation_name: 'divsionStandings',
                          query: 'query divsionStandings($id: Int!) { division(id: $id) { id teams { id name isBye } } }', variables: { id: id })
      row = data['division']
      raise UnexpectedResponse unless row.is_a?(Hash) && row['id'].to_s == id.to_s && row['teams'].is_a?(Array)

      row['teams'].reject do |team|
        team['isBye'] == true
      end.map { |team| { id: history_query_id(team['id']), name: team.fetch('name') } }
    end

    def fetch_history_roster(token:, team_id:)
      id = history_query_id(team_id)
      data = request_data(token: token, operation_name: 'CaptainOwnTeamRoster', query: ROSTER_QUERY,
                          variables: { id: id })
      row = data['team']
      raise UnexpectedResponse unless row.is_a?(Hash) && row['id'].to_s == id.to_s && row.dig('division',
                                                                                              'type') == 'EIGHT' && row['roster'].is_a?(Array)

      row['roster'].map do |player|
        raise UnexpectedResponse unless player['displayName'].is_a?(String) && player['displayName'].present?

        { id: history_query_id(player['id']).to_s, alias_id: history_query_id(player.dig('alias', 'id')).to_s,
          name: player['displayName'] }
      end
    end

    def fetch_alias_sessions(token:, alias_id:)
      id = history_query_id(alias_id)
      data = request_data(token: token, operation_name: 'CaptainAliasSessions', query: ALIAS_SESSIONS_QUERY,
                          variables: { id: id })
      self.class.project_alias_sessions(data, alias_id: id)
    end

    def fetch_alias_memberships(token:, alias_id:, session_id:)
      id = history_query_id(alias_id)
      data = request_data(token: token, operation_name: 'CaptainAliasMemberships', query: ALIAS_MEMBERSHIPS_QUERY,
                          variables: { id: id, session: history_query_id(session_id) })
      self.class.project_alias_memberships(data, alias_id: id)
    end

    def history_query_id(value)
      unless value.to_s.match?(/\A[1-9][0-9]{0,9}\z/) && value.to_i <= 2_147_483_647
        raise UnexpectedResponse, 'Invalid APA history identifier.'
      end

      value.to_i
    end
    private :history_query_id

    def self.project_alias_memberships(data, alias_id:)
      identity = data.is_a?(Hash) && data['alias']
      unless identity.is_a?(Hash) && identity['id'].to_s == alias_id.to_s && identity['players'].is_a?(Array)
        raise UnexpectedResponse, 'APA returned unsupported alias memberships.'
      end

      identity['players'].filter_map do |player|
        next unless player.is_a?(Hash) && player['team'].is_a?(Hash)

        team = player['team']
        next unless [player['id'], team['id']].all? { |id| id.to_s.match?(/\A[1-9][0-9]{0,9}\z/) }
        next unless team['name'].is_a?(String)

        { player_external_id: player['id'].to_s, team_external_id: team['id'].to_s, team_name: team['name'] }
      end.uniq
    end

    def self.project_alias_sessions(data, alias_id:)
      identity = data.is_a?(Hash) && data['alias']
      unless identity.is_a?(Hash) && identity['id'].to_s == alias_id.to_s && identity['sessions'].is_a?(Array)
        raise UnexpectedResponse, 'APA returned unsupported alias sessions.'
      end

      identity['sessions'].filter_map do |session|
        next unless session.is_a?(Hash) && session['id'].to_s.match?(/\A[1-9][0-9]{0,9}\z/)
        next unless session['name'].is_a?(String) && session['year'].is_a?(Integer)

        { external_id: session['id'].to_s, name: session['name'], year: session['year'] }
      end.uniq { |session| session[:external_id] }
    end

    def diagnose(token:, owner:)
      report = []
      probe = lambda do |label, operation, query, variables = nil, &summarize|
        started = Process.clock_gettime(Process::CLOCK_MONOTONIC)
        entry = { label: label, query: query, variables: variables }
        begin
          data = request_data(token: token, operation_name: operation, query: query, variables: variables)
          entry[:result] = summarize.call(data)
          entry[:status] = 'ok'
        rescue Error => e
          entry[:status] = e.class.name.demodulize
        ensure
          entry[:elapsed_ms] = ((Process.clock_gettime(Process::CLOCK_MONOTONIC) - started) * 1000).round
          report << entry
        end
        entry[:result]
      end
      viewer = probe.call('Viewer teams', 'CaptainOwnTeams', QUERY) do |data|
        teams = normalize_teams(data)
        { teams: teams.map { |team| team.slice(:external_id, :name, :format) } }
      end
      return report unless viewer

      stored = LeagueSnapshot.find_by(owner: owner)&.teams || []
      team = viewer[:teams].find { |row| row[:format] == 'EIGHT' }
      if team
        id = team[:external_id].to_i
        probe.call('Roster with aliases', 'CaptainOwnTeamRoster', ROSTER_QUERY, { id: id }) do |data|
          rows = Array(data.dig('team', 'roster'))
          { count: rows.size, aliases: rows.count { |row| row.dig('alias', 'id').present? } }
        end
        probe.call('Current schedule', 'CaptainOwnTeamSchedule', SCHEDULE_QUERY, { id: id }) do |data|
          rows = ScheduleProjection.call(data.dig('team', 'matches'), team_id: id.to_s)
          { count: rows.size, candidates: rows.count { |row| self.class.match_history_candidate?(row) } }
        end
      end
      report << { label: 'Retained schedules', status: 'local', result: stored.map do |row|
        matches = Array(row.dig('schedule', 'matches')).map(&:deep_symbolize_keys)
        { team: row['name'], count: matches.size, candidates: matches.count do |match|
          self.class.match_history_candidate?(match)
        end }
      end }
      historical = stored.flat_map do |row|
        Array(row.dig('schedule', 'matches')).map do |match|
          [row['external_id'], match.deep_symbolize_keys]
        end
      end.find { |_, match| self.class.match_history_candidate?(match) }
      if historical
        team_id, match = historical
        id = match[:external_id].to_i
        probe.call('Finalized match detail', 'CaptainMatchScores', MATCH_SCORES_QUERY, { id: id }) do |data|
          { projected_scores: MatchScoreProjection.call(data['match'], match_id: id.to_s, team_id: team_id).size }
        end
      end
      # Inspect a known, owner-scoped historical match that the portal displays as final.
      record = HistoryTeamMatch.where(session_id: HistorySession.where(owner: owner).select(:id)).find_by(external_id: '50268635')
      if record && !report.any? { |entry| %w[ExpiredToken Throttled RejectedToken].include?(entry[:status]) }
        query = MATCH_IDENTITIES_QUERY.gsub('roster { id alias { id } }', 'roster { id displayName alias { id } }').sub(
          'player { id }', 'player { id displayName alias { id } }'
        )
        probe.call('Deferred May 13 match completion and individual results', 'CaptainMatchScores', query,
                   { id: 50_268_635 }) do |data|
          match = data['match']
          raise UnexpectedResponse unless match.is_a?(Hash) && match['id'].to_s == record.external_id && match.dig(
            'home', 'id'
          ).to_s == record.home_team.external_id && match.dig('away', 'id').to_s == record.away_team.external_id

          { flags: match.slice('id', 'type', 'isFinalized', 'isScored'), results: Array(match['results']).map do |side|
            { side: side['homeAway'], scores: Array(side['scores']).map do |score|
              score.slice('id', 'player', 'matchPositionNumber', 'skillLevel', 'eightBallWins', 'winLoss', 'matchForfeited', 'doublesMatch', 'incompleteMatch', 'eightBallMatchPointsEarned')
            end }
          end }
        end
      end
      # Probe one own player and one opponent before enabling bulk history requests.
      own_players = stored.flat_map { |row| Array(row['players']) }
      opponents = stored.flat_map do |row|
        (row['opponent_rosters'] || {}).values.flat_map do |roster|
          Array(roster['players'])
        end
      end
      historical_aliases = stored.flat_map do |row|
        (row['match_score_history'] || {}).values.flat_map do |entry|
          (entry['player_aliases'] || {}).to_a
        end
      end.group_by(&:first)
      [['Own player sessions', own_players], ['Opponent sessions', opponents]].each do |label, players|
        ids = players.filter_map do |player|
          candidates = Array(historical_aliases[player['external_id']]).map(&:last)
          candidates << player['alias_external_id'] if player['alias_external_id'].present?
          candidates = candidates.uniq
          candidates.first if candidates.one?
        end
        id = ids.find { |value| value.to_s.match?(/\A[1-9][0-9]{0,9}\z/) && value.to_i <= 2_147_483_647 }
        next unless id
        break if report.any? { |entry| %w[ExpiredToken Throttled RejectedToken].include?(entry[:status]) }

        session_result = probe.call(label, 'CaptainAliasSessions', ALIAS_SESSIONS_QUERY, { id: id.to_i }) do |data|
          sessions = self.class.project_alias_sessions(data, alias_id: id)
          { count: sessions.size, sessions: sessions }
        end
        session = session_result && session_result[:sessions][1]
        next unless session && session[:external_id].to_i <= 2_147_483_647

        membership_result = probe.call(label.sub('sessions', 'historical memberships'), 'CaptainAliasMemberships',
                                       ALIAS_MEMBERSHIPS_QUERY, { id: id.to_i, session: session[:external_id].to_i }) do |data|
          memberships = self.class.project_alias_memberships(data, alias_id: id)
          { session: session, count: memberships.size, memberships: memberships }
        end
        next unless label == 'Opponent sessions' && membership_result

        known_team_ids = stored.map { |row| row['external_id'].to_s } + viewer[:teams].map do |row|
          row[:external_id].to_s
        end
        external = membership_result[:memberships].find { |row| !known_team_ids.include?(row[:team_external_id]) }
        next unless external && external[:team_external_id].to_i <= 2_147_483_647

        external_id = external[:team_external_id]
        external_schedule = probe.call('External historical team schedule', 'CaptainOwnTeamSchedule', SCHEDULE_QUERY,
                                       { id: external_id.to_i }) do |data|
          rows = self.class.project_historical_team_schedule(data, team_id: external_id)
          { team: external[:team_name], team_id: external_id, session: session, count: rows.size, candidates: rows.count do |row|
            self.class.match_history_candidate?(row)
          end, candidate_ids: rows.select do |row|
                 self.class.match_history_candidate?(row)
               end.map do |row|
                 row[:external_id]
               end }
        end
        known_match_ids = stored.flat_map do |row|
          Array(row.dig('schedule', 'matches')).map do |match|
            match['external_id'].to_s
          end
        end
        external_match = external_schedule && external_schedule[:candidate_ids].find do |match_id|
          !known_match_ids.include?(match_id.to_s)
        end
        unless external_match && external_match.to_s.match?(/\A[1-9][0-9]{0,9}\z/) && external_match.to_i <= 2_147_483_647
          next
        end

        probe.call('External historical match detail', 'CaptainMatchScores', MATCH_IDENTITIES_QUERY,
                   { id: external_match.to_i }) do |data|
          scores = MatchScoreProjection.call(data['match'], match_id: external_match.to_s, team_id: external_id)
          { projected_scores: scores.size, aliases: self.class.match_player_aliases(data['match']).size }
        end
      end
      # Verify the historical division route using the portal's observed operations.
      unless report.any? { |entry| %w[ExpiredToken Throttled RejectedToken].include?(entry[:status]) }
        query = 'query leagueDivisions($slug: String!, $session: Int) { league(slug: $slug) { id divisions(session: $session) { id name number type isMine session { id name } } } }'
        divisions = probe.call('Summer 2026 historical divisions', 'leagueDivisions', query,
                               { slug: 'Philadelphia', session: 139 }) do |data|
          league = data['league']
          unless league.is_a?(Hash) && league['id'].to_s == '1060' && league['divisions'].is_a?(Array)
            raise UnexpectedResponse
          end

          league['divisions'].select do |row|
            row['type'] == 'EIGHT' && row['isMine'] == true && row.dig('session', 'id').to_s == '139'
          end
        end
        Array(divisions).first(2).each do |division|
          break if report.any? { |entry| %w[ExpiredToken Throttled RejectedToken].include?(entry[:status]) }

          id = history_query_id(division['id'])
          query = 'query divsionStandings($id: Int!) { division(id: $id) { id teams { id name number isBye } } }'
          teams = probe.call("Historical division #{id} teams", 'divsionStandings', query, { id: id }) do |data|
            row = data['division']
            raise UnexpectedResponse unless row.is_a?(Hash) && row['id'].to_s == id.to_s && row['teams'].is_a?(Array)

            row['teams'].reject { |team| team['isBye'] == true }
          end
          Array(teams).sort_by { |team| team['name'] == 'Watkins Drinkery' ? 0 : 1 }.first(8).each do |team|
            break if report.any? { |entry| %w[ExpiredToken Throttled RejectedToken].include?(entry[:status]) }

            team_id = history_query_id(team['id'])
            roster = probe.call("Historical roster #{team_id} / #{team['name']}", 'CaptainOwnTeamRoster', ROSTER_QUERY,
                                { id: team_id }) do |data|
              row = data['team']
              unless row.is_a?(Hash) && row['id'].to_s == team_id.to_s && row['roster'].is_a?(Array)
                raise UnexpectedResponse
              end

              { team_id: team_id, count: row['roster'].size, players: row['roster'].map do |player|
                player.slice('id', 'displayName', 'alias', 'skillLevel')
              end }
            end
            break if roster && roster[:players].any? { |player| player.dig('alias', 'id').to_s == '3368564' }
          end
        end
      end
      # Inspect empty completed memberships without mutating checkpoints.
      checkpoints = HistoryDiscoveryCheckpoint.where(owner: owner, alias_external_id: own_players.filter_map do |player|
        player['alias_external_id']
      end.uniq)
      empty_sessions = checkpoints.flat_map do |checkpoint|
        known = HistoryMembership.joins(:player,
                                        team: :session).where(apa_history_players: { owner_id: owner.id,
                                                                                     alias_external_id: checkpoint.alias_external_id }).pluck('apa_history_sessions.external_id')
        checkpoint.sessions.select do |session|
          checkpoint.completed_session_ids.include?(session['external_id']) && !known.include?(session['external_id'])
        end.map do |session|
          [
            checkpoint.alias_external_id, session
          ]
        end
      end
      empty_sessions.sort_by do |alias_id, session|
        [alias_id == '3368564' ? 0 : 1, -session['external_id'].to_i]
      end.first(3).each do |alias_id, session|
        break if report.any? { |entry| %w[ExpiredToken Throttled RejectedToken].include?(entry[:status]) }

        variables = { id: history_query_id(alias_id), session: history_query_id(session['external_id']) }
        [ALIAS_MEMBERSHIPS_QUERY, ALIAS_MEMBERSHIPS_QUERY.sub(', format: EIGHT', '')].each_with_index do |query, index|
          probe.call("Empty membership #{alias_id} / #{session['name']} (#{index.zero? ? 'EIGHT' : 'unfiltered'})",
                     'CaptainAliasMemberships', query, variables) do |data|
            rows = data.dig('alias', 'players')
            memberships = self.class.project_alias_memberships(data, alias_id: alias_id)
            { raw_count: rows.size, projected_count: memberships.size, memberships: memberships, rows: rows.filter_map do |row|
              row.slice('id', 'team') if row.is_a?(Hash)
            end }
          end
          break if report.any? { |entry| %w[ExpiredToken Throttled RejectedToken].include?(entry[:status]) }
        end
      end
      failed = HistoryTeamMatch.where(session_id: HistorySession.where(owner: owner).select(:id),
                                      scores_failure: 'unresolved_score_identities').order(:external_id).limit(2)
      failed.each do |record|
        break if report.any? { |entry| %w[ExpiredToken Throttled RejectedToken].include?(entry[:status]) }

        id = history_query_id(record.external_id)
        query = MATCH_IDENTITIES_QUERY.gsub('roster { id alias { id } }', 'roster { id displayName alias { id } }')
        [query,
         query.sub('player { id }', 'player { id displayName alias { id } }')].each_with_index do |candidate, index|
          probe.call("Failed match #{id}: #{index.zero? ? 'roster identity coverage' : 'scoresheet player aliases'}",
                     'CaptainMatchScores', candidate, { id: id }) do |data|
            match = data['match']
            scores = MatchScoreProjection.call(match, match_id: id, team_id: record.home_team.external_id)
            roster_ids = %w[home away].to_h do |side|
              [side, Array(match.dig(side, 'roster')).filter_map do |row|
                row['id'].to_s if row.dig('alias', 'id').present? && row['displayName'].present?
              end]
            end
            { projected_scores: scores.size, sides: Array(match['results']).map do |result|
              side = result['homeAway'].to_s.downcase
              rows = Array(result['scores']).select do |row|
                scores.any? do |score|
                  score[:external_id] == row['id'].to_s
                end
              end
              { side: side, roster_count: roster_ids.fetch(side, []).size, score_count: rows.size,
                missing_roster_player_ids: rows.filter_map do |row|
                  row.dig('player', 'id').to_s unless roster_ids.fetch(side, []).include?(row.dig('player', 'id').to_s)
                end,
                score_player_alias_count: rows.count { |row| row.dig('player', 'alias', 'id').present? },
                score_player_name_count: rows.count { |row| row.dig('player', 'displayName').present? } }
            end }
          end
          break if report.any? { |entry| %w[ExpiredToken Throttled RejectedToken].include?(entry[:status]) }
        end
      end
      report << { label: 'Stored player identity coverage', status: 'local', result: stored.map do |row|
        { team: row['name'], team_id: row['external_id'], players: Array(row['players']).map do |player|
          player.slice('name', 'external_id', 'alias_external_id', 'skill_level')
        end,
          imported_scores: (row['match_score_history'] || {}).values.flat_map do |entry|
            Array(entry['scores'])
          end.group_by { |score| score['player_external_id'] }.transform_values do |scores|
            scores.group_by do |score|
              score['skill_level']
            end.transform_values(&:size)
          end }
      end }
      report
    end

    private

    def opponent_error_status(error)
      case error
      when RejectedToken then 'access_rejected'
      when Throttled then 'rate_limited'
      when UnexpectedResponse then 'unsupported_response'
      else 'unavailable'
      end
    end

    def fetch_verified_roster(token, team, include_player_stats: false, alias_fallback: false)
      id = team.fetch(:external_id)
      operation = include_player_stats ? 'CaptainOwnTeamRosterStatistics' : 'CaptainOwnTeamRoster'
      query = include_player_stats ? ROSTER_STATS_QUERY : ROSTER_QUERY
      data = request_data(token: token, operation_name: operation, query: query, variables: { id: id.to_i })
      normalize_roster(data, id, team.fetch(:name), include_player_stats: include_player_stats)
    rescue UnexpectedResponse
      raise unless alias_fallback

      # Older roster projection remains available when the alias expansion is unsupported.
      data = request_data(token: token, operation_name: operation, query: query.sub(' alias { id }', ''),
                          variables: { id: id.to_i })
      normalize_roster(data, id, team.fetch(:name), include_player_stats: include_player_stats)
    end

    def request_data(token:, operation_name:, query:, variables: nil)
      unless @token_manager && token.nil?
        return execute_operation(token: authorization_header(token), operation_name: operation_name, query: query,
                                 variables: variables)
      end

      current = @token_manager.authorization(client: self)
      begin
        execute_operation(token: current, operation_name: operation_name, query: query, variables: variables)
      rescue ExpiredToken, AuthenticationRequired
        replacement = @token_manager.authorization(client: self, rejected: current)
        begin
          execute_operation(token: replacement, operation_name: operation_name, query: query, variables: variables)
        rescue ExpiredToken, AuthenticationRequired
          @token_manager.reject(replacement)
          raise
        end
      end
    end

    def execute_operation(operation_name:, query:, variables: nil, token: nil)
      request = Net::HTTP::Post.new(PATH)
      request['Authorization'] = token if token
      request['Content-Type'] = 'application/json'
      request['Accept'] = 'application/json'
      request['Accept-Encoding'] = 'identity'
      request['User-Agent'] = 'LuisMercado-Captain-Dashboard/temporary'
      # The community client reports a one-element batch envelope.
      operation = { operationName: operation_name, query: query }
      operation[:variables] = variables if variables
      request.body = JSON.generate([operation])

      status, body = @transport.call(request)
      case status
      when 401
        raise(@token_manager ? AuthenticationRequired : RejectedToken,
              'APA rejected the temporary token. It may be expired or lack access.')
      when 403
        raise RejectedToken, 'APA rejected the temporary token. It may be expired or lack access.'
      when 429
        raise Throttled, 'APA is rate limiting requests. Wait before trying again.'
      when 200
        normalize_response(body)
      else
        raise Unavailable, 'APA did not accept the temporary connection.'
      end
    rescue JSON::ParserError
      raise UnexpectedResponse, 'APA returned an unexpected response.', cause: nil
    rescue Timeout::Error, SocketError, IOError, EOFError, SystemCallError,
           OpenSSL::SSL::SSLError, Net::ProtocolError
      raise Unavailable, 'Unable to reach APA securely. Try again later.', cause: nil
    end

    def authorization_header(value)
      # Accept raw token characters or an explicitly supplied Bearer prefix.
      # Do not rewrite the provider's authorization format or allow other schemes,
      # whitespace around the credential, header injection, or a bare prefix.
      unless value.is_a?(String) && value.bytesize.between?(1, MAX_TOKEN_BYTES) && value.ascii_only? &&
             value.match?(%r{\A(?:Bearer +)?[A-Za-z0-9._~+/-]+=*\z}i) &&
             !value.casecmp?('Bearer')
        raise InvalidToken, 'Enter a valid short-lived APA authorization token.'
      end

      value
    end

    def perform_request(request)
      # No proxy environment, redirects, retries, user-selected URLs, or
      # transport debug output. Verify the remote certificate and hostname.
      http = Net::HTTP.new(HOST, 443, nil)
      http.use_ssl = true
      http.verify_mode = OpenSSL::SSL::VERIFY_PEER
      http.verify_hostname = true
      http.open_timeout = 4
      http.read_timeout = 6
      http.write_timeout = 4
      http.max_retries = 0
      body = +''
      status = nil

      Timeout.timeout(12) do
        http.start do |connection|
          connection.request(request) do |response|
            status = response.code.to_i
            response.read_body do |chunk|
              if body.bytesize + chunk.bytesize > MAX_RESPONSE_BYTES
                raise UnexpectedResponse, 'APA response exceeds the temporary probe limit.'
              end

              body << chunk
            end
          end
        end
      end

      [status, body]
    end

    def normalize_response(body)
      unless body.is_a?(String) && body.bytesize <= MAX_RESPONSE_BYTES
        raise UnexpectedResponse, 'APA response exceeds the temporary probe limit.'
      end

      payload = JSON.parse(body)
      payload = payload.first if payload.is_a?(Array) && payload.length == 1
      raise UnexpectedResponse, 'APA returned an unexpected response.' unless payload.is_a?(Hash)

      if payload['errors'].present?
        # Do not expose or log provider-supplied messages, identifiers or data.
        errors = payload['errors']
        codes = if errors.is_a?(Array)
                  errors.filter_map do |error|
                    extensions = error.is_a?(Hash) && error['extensions']
                    extensions['code'] if extensions.is_a?(Hash)
                  end
                else
                  []
                end
        if codes.include?('TOKEN_EXPIRED')
          raise ExpiredToken, 'APA reports that the authorization credential has expired.'
        end
        if codes.include?('UNAUTHENTICATED')
          raise(@token_manager ? AuthenticationRequired : RejectedToken,
                'APA rejected the temporary token. It may be expired or lack access.')
        end
        if codes.include?('FORBIDDEN')
          raise RejectedToken, 'APA rejected the temporary token. It may be expired or lack access.'
        end

        raise UnexpectedResponse, 'APA did not return the expected team data.'
      end

      payload['data']
    end

    def normalize_teams(data)
      viewer = data.is_a?(Hash) && data['viewer']
      raise UnexpectedResponse, 'APA returned no viewer account for this authorization value.' unless viewer.is_a?(Hash)

      unless viewer['__typename'] == 'Member'
        raise UnexpectedResponse, 'APA returned a viewer, but it was not a Member account.'
      end

      teams = viewer['teams']
      unless teams.is_a?(Array) && teams.length <= MAX_TEAMS
        raise UnexpectedResponse, 'APA did not return the expected team list.'
      end

      teams.map do |team|
        raise UnexpectedResponse, 'APA returned an unsupported team record.' unless team.is_a?(Hash)

        id = team['id']
        name = team['name']
        division = team['division']
        format = division.is_a?(Hash) ? division['type'] : nil
        unless (id.is_a?(Integer) || id.is_a?(String)) && valid_text?(id.to_s, 80) &&
               valid_text?(name, 120) && (format.nil? || valid_text?(format, 40))
          raise UnexpectedResponse, 'APA returned an unsupported team record.'
        end

        # External IDs remain strings; the separate manual sync can persist them.
        { external_id: id.to_s, name: name, format: format }.tap do |record|
          if division.is_a?(Hash)
            record[:division_external_id] = division['id'].to_s if division['id'].present?
            record[:session_external_id] = division.dig('session', 'id').to_s if division.dig('session', 'id').present?
          end
        end
      end
    end

    def normalize_roster(data, team_id, fallback_team_name, include_player_stats: false)
      team = data.is_a?(Hash) && data['team']
      unless team.is_a?(Hash) && (team['id'].is_a?(String) || team['id'].is_a?(Integer)) &&
             team['id'].to_s == team_id && team['division'].is_a?(Hash) && team['division']['type'] == 'EIGHT'
        raise UnexpectedResponse, 'APA did not return the selected 8-ball team.'
      end

      rows = team['roster']
      raise UnexpectedResponse, 'APA returned no players for the selected team.' if rows == []
      unless rows.is_a?(Array) && rows.length.between?(1, Rosters::LiveSnapshot::MAX_PLAYERS)
        raise UnexpectedResponse, 'APA did not return a supported roster.'
      end

      raise UnexpectedResponse, 'APA returned an unsupported roster record.' unless rows.all? { |row| row.is_a?(Hash) }

      Rosters::LiveSnapshot.new(source: 'apa_temporary', team_name: team['name'],
                                fallback_team_name: fallback_team_name, rows: rows, include_player_stats: include_player_stats)
    end

    def valid_text?(value, max)
      value.is_a?(String) && value.strip.length.between?(1, max) &&
        !value.match?(/[[:cntrl:]]/)
    end
  end
end
