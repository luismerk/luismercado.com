module Apa
  class PasswordResetsController < BaseController
    include PasswordResetActions
    skip_before_action :require_authentication
    skip_before_action :require_captain_access

    private

    def pool_reset? = false
  end
end
