module Apa
  class DashboardController < BaseController
    def index
    end

    def me
      render json: { email_address: current_user.email_address }
    end
  end
end
