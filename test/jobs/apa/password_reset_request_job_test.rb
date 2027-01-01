require 'test_helper'
require 'minitest/mock'

module Apa
  class PasswordResetRequestJobTest < ActiveSupport::TestCase
    test 'pool administrator receives a reset email' do
      user = User.create!(email_address: 'reset-job@example.test', practice_display_name: 'Reset Job',
                          role: :admin, password: 'original-password')
      calls = []
      delivery = ->(**args) { calls << args }
      PasswordResetDelivery.stub(:call, delivery) do
        PasswordResetRequestJob.perform_now(' RESET-JOB@example.test ', true)
        PasswordResetRequestJob.perform_now('unknown@example.test', true)
      end
      assert_equal 1, calls.size
      assert_equal user, calls.first[:user]
      assert calls.first[:pool]
      assert calls.first[:token].present?
    end
  end
end
