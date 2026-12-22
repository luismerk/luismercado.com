module Pool
  class PracticeMatchesController < Apa::PracticeMatchesController
    private

    def current_login_session
      return @current_login_session if defined?(@current_login_session)

      @current_login_session = Apa::LoginSession.active_for(cookies.encrypted[:pool_session])
    end
  end
end
