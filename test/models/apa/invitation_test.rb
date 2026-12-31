require 'test_helper'

module Apa
  class InvitationTest < ActiveSupport::TestCase
    setup do
      @email = 'captain@example.test'
      @tokens = []
      @delivery = lambda { |email:, token:|
        assert_equal @email, email
        @tokens << token
      }
    end

    test 'bootstrap sends once, stores a digest, and does not create a user until redemption' do
      assert_equal :invited, BootstrapAdmin.call(email: @email, delivery: @delivery)
      assert_equal :already_invited, BootstrapAdmin.call(email: @email, delivery: @delivery)
      assert_equal 1, @tokens.size
      assert_equal Invitation.digest(@tokens.first), Invitation.find_by!(email_address: @email).token_digest
      assert_not User.exists?(email_address: @email)

      user = Invitation.redeem!(token: @tokens.first, password: 'long-password-123',
                                password_confirmation: 'long-password-123')
      assert user.admin?
      assert user.authenticate('long-password-123')
      assert_raises(Invitation::InvalidInvitation) do
        Invitation.redeem!(token: @tokens.first, password: 'new-password-123',
                           password_confirmation: 'new-password-123')
      end
      assert_equal :already_initialized, BootstrapAdmin.call(email: @email, delivery: @delivery)
    end

    test 'expired invitation is replaced and old token rejected' do
      BootstrapAdmin.call(email: @email, delivery: @delivery)
      Invitation.find_by!(email_address: @email).update!(expires_at: 1.second.ago)
      assert_equal :invited, BootstrapAdmin.call(email: @email, delivery: @delivery)
      assert_equal 2, @tokens.size
      assert_raises(Invitation::InvalidInvitation) do
        Invitation.redeem!(token: @tokens.first, password: 'long-password-123',
                           password_confirmation: 'long-password-123')
      end
    end

    test 'delivery failure rolls back invitation so a deploy may retry' do
      assert_raises(InvitationDelivery::DeliveryError) do
        BootstrapAdmin.call(email: @email, delivery: ->(**) { raise InvitationDelivery::DeliveryError })
      end
      assert_not Invitation.exists?(email_address: @email)
      assert_equal :invited, BootstrapAdmin.call(email: @email, delivery: @delivery)
    end

    test 'deployment continues after delivery error but retains no pending invitation' do
      warnings = []
      failing = ->(**) { raise InvitationDelivery::DeliveryError, 'SES test error' }
      assert_equal :delivery_failed,
                   BootstrapAdmin.call_on_deploy(email: @email, delivery: failing, report: warnings.method(:push))
      assert_includes warnings.first, 'Retry apa:bootstrap_admin'
      assert_not Invitation.exists?(email_address: @email)
      assert_equal :invited, BootstrapAdmin.call(email: @email, delivery: @delivery)
    end

    test 'deployment does not swallow unexpected database or configuration errors' do
      assert_raises(ActiveRecord::ConnectionNotEstablished) do
        BootstrapAdmin.call_on_deploy(email: @email, delivery: ->(**) { raise ActiveRecord::ConnectionNotEstablished })
      end
      assert_raises(BootstrapAdmin::ConfigurationError) { BootstrapAdmin.call_on_deploy(email: '') }
    end

    test 'never promotes an existing member' do
      user = User.create!(email_address: @email, password: 'long-password-123')
      assert_raises(BootstrapAdmin::ConfigurationError) { BootstrapAdmin.call(email: @email, delivery: @delivery) }
      assert user.reload.member?
      assert_empty @tokens
    end
  end
end
