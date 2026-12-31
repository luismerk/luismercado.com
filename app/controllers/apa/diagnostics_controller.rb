module Apa
  class DiagnosticsController < BaseController
    wrap_parameters false

    def create
      return render json: { error: 'Administrator access required.' }, status: :forbidden unless current_user.admin?
      return render json: { error: 'Diagnostics disabled.' }, status: :not_found unless ManualLeagueSync.enabled?
      return render json: { error: 'HTTPS required.' }, status: :forbidden if Rails.env.production? && !request.ssl?
      unless request.media_type == 'application/json'
        return render json: { error: 'Send JSON.' },
                      status: :unsupported_media_type
      end

      input = request.request_parameters
      unless request.query_parameters.empty? && input.keys.sort == %w[confirmed
                                                                      temporary_token] && input['confirmed'] == true
        return render json: { error: 'Confirm authorized use and enter a token.' }, status: :unprocessable_content
      end

      render json: { probes: TemporaryConnection.new.diagnose(token: input['temporary_token'], owner: current_user) }
    end
  end
end
