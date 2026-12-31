module Apa
  class RostersController < BaseController
    wrap_parameters false

    # Nothing is written to the database or sent to APA. CSRF protection
    # and the existing authenticated, non-cacheable API boundary still apply.
    def preview
      unless request.media_type == 'application/json'
        return render json: { error: 'Send a JSON roster.' }, status: :unsupported_media_type
      end

      snapshot = Rosters::ManualProvider.new(request.request_parameters['roster']).fetch_roster
      render json: { roster: snapshot.to_h, saved: false }
    rescue Rosters::Snapshot::Invalid => e
      render json: { error: e.message }, status: :unprocessable_content
    end

    def import_preview
      unless request.media_type == 'application/json'
        return render json: { error: 'Send a JSON roster.' }, status: :unsupported_media_type
      end

      unless request.query_parameters.empty? && request.request_parameters.keys.sort == %w[confirmed roster] &&
             request.request_parameters['confirmed'] == true
        return render json: { error: 'Confirm permission to use the roster before importing.' },
                      status: :unprocessable_content
      end

      snapshot = Rosters::PastedProvider.new(request.request_parameters['roster']).fetch_roster
      render json: { roster: snapshot.to_h, saved: false }
    rescue Rosters::Snapshot::Invalid => e
      render json: { error: e.message }, status: :unprocessable_content
    end
  end
end
