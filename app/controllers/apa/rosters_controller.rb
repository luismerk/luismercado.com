module Apa
  class RostersController < BaseController
    wrap_parameters false

    # Nothing is written to the database or sent to APA. CSRF protection
    # and the existing authenticated, non-cacheable API boundary still apply.
    def preview
      unless request.media_type == "application/json"
        return render json: { error: "Send a JSON roster." }, status: :unsupported_media_type
      end

      snapshot = Rosters::ManualProvider.new(request.request_parameters["roster"]).fetch_roster
      render json: { roster: snapshot.to_h, saved: false }
    rescue Rosters::Snapshot::Invalid => error
      render json: { error: error.message }, status: :unprocessable_entity
    end
  end
end
