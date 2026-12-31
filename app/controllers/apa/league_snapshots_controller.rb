module Apa
  class LeagueSnapshotsController < BaseController
    wrap_parameters false

    def show
      forget_temporary_authorization
      render json: payload(LeagueSnapshot.find_by(owner: current_user))
    end

    def create
      validate_request
      return if performed?

      input, managed = authorization_input
      return if performed?

      validate_input(input)
      return if performed?

      validate_match(input)
      return if performed?

      retry_started_at, sync_started_at = sync_timestamps(input)
      return if performed?

      execute_sync(input, managed, retry_started_at, sync_started_at)
    rescue TemporaryConnection::InvalidToken, TemporaryConnection::RejectedToken
      render json: { error: 'APA rejected the supplied authorization. Enter a valid token. Previous data was kept.' },
             status: :unprocessable_content
    rescue TemporaryConnection::Throttled
      render json: { error: 'APA is rate limiting requests. Previous data was kept. Try again later.' },
             status: :too_many_requests
    rescue TemporaryConnection::UnexpectedResponse, TemporaryConnection::Unavailable,
           TemporaryConnection::ForbiddenTeam, TemporaryConnection::Disabled
      render json: { error: 'APA could not complete the sync. Previous data was kept.' }, status: :bad_gateway
    rescue ManualLeagueSync::Superseded
      render json: { error: 'A newer sync already completed. Reload your teams.' }, status: :conflict
    end

    private

    def validate_request
      return render json: { error: 'Administrator access required.' }, status: :forbidden unless current_user.admin?
      unless ManualLeagueSync.enabled?
        return render json: { error: 'Manual APA sync is not enabled.' },
                      status: :service_unavailable
      end
      return render json: { error: 'HTTPS required.' }, status: :forbidden if Rails.env.production? && !request.ssl?
      unless request.media_type == 'application/json'
        return render json: { error: 'Send JSON.' },
                      status: :unsupported_media_type
      end

    end

    def authorization_input
      input = request.request_parameters
      managed = input['managed_authorization'] == true
      if input.key?('managed_authorization')
        unless managed && !input.key?('temporary_token') && ManagedAccessToken.allowed?(current_user)
          return render json: { error: 'Managed APA authorization is unavailable. Use manual authorization instead.' },
                        status: :unprocessable_content
        end

        # Reuse the existing strict allowlist; the nil token is internal only.
        input = input.except('managed_authorization').merge('temporary_token' => nil)
      end
      [input, managed]
    end

    def validate_input(input)
      unless request.query_parameters.empty? && [%w[confirmed temporary_token],
                                                 %w[confirmed include_player_stats temporary_token], %w[confirmed history_only temporary_token], %w[confirmed history_only sync_started_at temporary_token], %w[confirmed full_history history_only sync_started_at temporary_token], %w[confirmed full_history history_only temporary_token], %w[confirmed history_only retry_started_at temporary_token], %w[confirmed history_only retry_unresolved temporary_token], %w[confirmed history_only partial_only retry_unresolved temporary_token], %w[confirmed history_only match_external_id temporary_token], %w[confirmed history_only partial_only retry_started_at temporary_token]].include?(input.keys.sort) &&
             input['confirmed'] == true && (!input.key?('retry_unresolved') || input['retry_unresolved'] == true) && (!input.key?('partial_only') || input['partial_only'] == true) && (!input.key?('full_history') || input['full_history'] == true) && (!input.key?('history_only') || input['history_only'] == true) && (!input.key?('include_player_stats') || [
               true, false
             ].include?(input['include_player_stats']))
        return render json: { error: 'Provide a fresh authorization value and confirm authorized use.' },
                      status: :unprocessable_content
      end

    end

    def validate_match(input)
      if input.key?('match_external_id')
        id = input['match_external_id']
        unless id.is_a?(String) && id.match?(/\A[0-9]{1,10}\z/) && HistoryMatchImport.retryable(HistoryTeamMatch.where(session_id: HistorySession.where(owner: current_user).select(:id), external_id: id)).where(
          'starts_at <= ? OR (home_points IS NOT NULL AND away_points IS NOT NULL)', Time.current
        ).exists?
          return render json: { error: 'No eligible unresolved match found.' }, status: :unprocessable_content
        end
      end
    end

    def sync_timestamps(input)
      retry_started_at = nil
      if input.key?('retry_started_at')
        begin
          retry_started_at = Time.iso8601(input['retry_started_at'].to_s)
        rescue ArgumentError
          return render json: { error: 'Invalid retry start time.' }, status: :unprocessable_content
        end
        unless retry_started_at.between?(2.hours.ago, Time.current)
          return render json: { error: 'Retry session expired or clock is incorrect. Start a new retry.' },
                        status: :unprocessable_content
        end
      end
      sync_started_at = nil
      if input.key?('sync_started_at')
        begin
          sync_started_at = Time.iso8601(input['sync_started_at'].to_s)
        rescue ArgumentError
          return render json: { error: 'Invalid sync start time.' }, status: :unprocessable_content
        end
        unless sync_started_at.between?(2.hours.ago, Time.current)
          return render json: { error: 'Sync session expired or clock is incorrect.' }, status: :unprocessable_content
        end
      end
      [retry_started_at, sync_started_at]
    end

    def execute_sync(input, managed, retry_started_at, sync_started_at)
      forget_temporary_authorization
      connection = managed ? TemporaryConnection.new(token_manager: ManagedAccessToken::SHARED) : TemporaryConnection.new
      if input['history_only'] == true
        retry_started_at ||= Time.current if input['retry_unresolved'] == true
        sync_started_at ||= Time.current unless retry_started_at || input['match_external_id']
        history = ManualHistorySync.new(owner: current_user, connection: connection).call(
          token: input['temporary_token'], retry_started_at: retry_started_at, match_external_id: input['match_external_id'], full_history: input['full_history'] == true, partial_only: input['partial_only'] == true, sync_started_at: sync_started_at
        )
        return render json: payload(LeagueSnapshot.find_by(owner: current_user)).merge(history_progress: history,
                                                                                       sync_started_at: sync_started_at&.iso8601(6), retry_started_at: retry_started_at&.iso8601(6))
      end
      snapshot = ManualLeagueSync.new(owner: current_user, connection: connection).call(
        token: input['temporary_token'], include_player_stats: input['include_player_stats'] == true
      )
      render json: payload(snapshot)
    end

    def payload(snapshot)
      { source: 'apa_snapshot', teams: snapshot&.teams || [], synced_at: snapshot&.synced_at,
        sync_available: current_user.admin? && ManualLeagueSync.enabled?,
        managed_sync_available: ManualLeagueSync.enabled? && !!ManagedAccessToken.allowed?(current_user),
        history_progress: current_user.admin? ? ManualHistorySync.new(owner: current_user).progress : nil,
        data_coverage: current_user.admin? ? DataCoverage.new(owner: current_user).call : nil,
        division_evidence: SessionDivisionEvidence.new(owner: current_user).call(teams: snapshot&.teams || []),
        history_evidence: HistoryEvidence.new(owner: current_user).call(teams: snapshot&.teams || []) }
    end
  end
end
