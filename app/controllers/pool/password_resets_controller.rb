module Pool
  class PasswordResetsController < BaseController
    include Apa::PasswordResetActions
    skip_before_action :require_authentication

    private

    def pool_reset? = true
  end
end
