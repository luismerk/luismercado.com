module Pool
  class PracticeInvitationsController < BaseController
    before_action :require_admin
    rate_limit to: 5, within: 3.minutes, only: :create,
               store: ActiveSupport::Cache::MemoryStore.new,
               with: lambda {
                 render plain: 'Too many invitation attempts. Try again later.', status: :too_many_requests
               }

    def index
      load_invitations
    end

    def create
      result = Apa::PracticeInvitation.call(email: params[:email_address], delivery: lambda { |**args|
        Apa::InvitationDelivery.call(**args, pool: true)
      })
      notice = result == :already_invited ? 'An active invitation has already been sent.' : 'Practice invitation sent.'
      redirect_to pool_practice_invitations_path, status: :see_other, notice: notice
    rescue Apa::PracticeInvitation::InvalidInvitation => e
      render_error(e.message)
    rescue Apa::InvitationDelivery::DeliveryError
      render_error('The invitation could not be delivered. Please try again later.', status: :service_unavailable)
    end

    private

    def require_admin
      head :forbidden unless current_user&.admin?
    end

    def load_invitations
      @invitations = Apa::Invitation.practice_only.order(created_at: :desc)
    end

    def render_error(message, status: :unprocessable_entity)
      flash.now[:alert] = message
      load_invitations
      render :index, status: status
    end
  end
end
