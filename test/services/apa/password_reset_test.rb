require 'test_helper'

module Apa
  class PasswordResetTest < ActiveSupport::TestCase
    setup do
      @user = User.create!(email_address: 'reset@example.test', practice_display_name: 'Reset Test',
                           role: :practice_only, password: 'original-password')
    end

    test 'redeeming a token changes password and revokes sessions' do
      LoginSession.issue!(@user)
      token = PasswordReset.issue(@user)
      redeem(token)
      assert @user.reload.authenticate('replacement-password')
      assert_empty @user.login_sessions
      assert_raises(PasswordReset::InvalidToken) { redeem(token) }
    end

    test 'expired tokens are rejected' do
      token = PasswordReset.issue(@user)
      travel 31.minutes do
        assert_raises(PasswordReset::InvalidToken) { redeem(token) }
      end
    end

    test 'malformed tokens are rejected' do
      assert_raises(PasswordReset::InvalidToken) { redeem('invalid') }
    end

    test 'pool can reset administrator accounts' do
      @user.update!(role: :admin)
      token = PasswordReset.issue(@user)
      redeem(token, pool: true)
      assert @user.reload.authenticate('replacement-password')
    end

    test 'invalid password does not consume token' do
      token = PasswordReset.issue(@user)
      assert_raises(ActiveRecord::RecordInvalid) do
        PasswordReset.redeem!(token: token, password: 'short', password_confirmation: 'short')
      end
      redeem(token)
      assert @user.reload.authenticate('replacement-password')
    end

    test 'empty or mismatched passwords cannot redeem a token' do
      token = PasswordReset.issue(@user)
      [['', ''], ['replacement-password', nil], ['a' * 73, 'a' * 73]].each do |password, confirmation|
        assert_raises(ActiveRecord::RecordInvalid) do
          PasswordReset.redeem!(token: token, password: password, password_confirmation: confirmation)
        end
        assert @user.reload.authenticate('original-password')
      end
      redeem(token)
    end

    private

    def redeem(token, pool: false)
      PasswordReset.redeem!(token: token, password: 'replacement-password',
                            password_confirmation: 'replacement-password', pool: pool)
    end
  end
end
