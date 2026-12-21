module Apa
  class DashboardController < BaseController
    skip_before_action :require_captain_access, only: :index

    def index
      redirect_to "/practice" if current_user.practice_only? && request.path != "/practice"
    end

    def me
      render json: { email_address: current_user.email_address }
    end
  end
end
