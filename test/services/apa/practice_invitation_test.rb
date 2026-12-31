require 'test_helper'

module Apa
  class PracticeInvitationTest < ActiveSupport::TestCase
    setup do
      @email = 'practice-player@example.test'
      @tokens = []
      @delivery = lambda do |email:, token:, role:|
        assert_equal @email, email
        assert_equal :practice_only, role
        @tokens << token
      end
    end

    test 'only sends once until expiry then replaces token' do
      assert_equal :invited, PracticeInvitation.call(email: @email.upcase, delivery: @delivery)
      assert_equal :already_invited, PracticeInvitation.call(email: @email, delivery: @delivery)
      assert_equal 1, @tokens.length
      invitation = Invitation.find_by!(email_address: @email)
      invitation.update!(expires_at: 1.second.ago)
      assert_equal :invited, PracticeInvitation.call(email: @email, delivery: @delivery)
      assert_equal 2, @tokens.length
      assert_raises(Invitation::InvalidInvitation) do
        Invitation.redeem!(token: @tokens.first, password: 'long-password-123',
                           password_confirmation: 'long-password-123')
      end
      user = Invitation.redeem!(token: @tokens.last, password: 'long-password-123',
                                password_confirmation: 'long-password-123')
      assert user.practice_only?
      assert_raises(PracticeInvitation::InvalidInvitation) { PracticeInvitation.call(email: @email, delivery: @delivery) }
    end

    test 'does not replace administrator invitation or existing member' do
      BootstrapAdmin.call(email: @email, delivery: ->(**) {})
      assert_raises(PracticeInvitation::InvalidInvitation) { PracticeInvitation.call(email: @email, delivery: @delivery) }
      assert Invitation.find_by!(email_address: @email).admin?
      Invitation.find_by!(email_address: @email).destroy!
      User.create!(email_address: @email, password: 'long-password-123')
      assert_raises(PracticeInvitation::InvalidInvitation) { PracticeInvitation.call(email: @email, delivery: @delivery) }
      assert User.find_by!(email_address: @email).member?
      assert_empty @tokens
    end

    test 'invalid email and failed delivery do not reserve invitations' do
      assert_raises(PracticeInvitation::InvalidInvitation) { PracticeInvitation.call(email: 'invalid', delivery: @delivery) }
      assert_raises(InvitationDelivery::DeliveryError) do
        PracticeInvitation.call(email: @email, delivery: ->(**) { raise InvitationDelivery::DeliveryError })
      end
      assert_not Invitation.exists?(email_address: @email)
    end
  end
end
