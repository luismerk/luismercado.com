require 'test_helper'
require 'json'

module Apa
  class PasswordResetDeliveryTest < ActiveSupport::TestCase
    Status = Struct.new(:exitstatus) do
      def success? = exitstatus.zero?
    end

    setup do
      @original = ENV.to_h.slice('APA_INVITATION_FROM_EMAIL', 'APA_HOST', 'POOL_HOST')
      ENV.update('APA_INVITATION_FROM_EMAIL' => 'sender@example.test',
                 'APA_HOST' => 'apa.example.test', 'POOL_HOST' => 'pool.example.test')
      @user = User.new(email_address: 'reset@example.test')
    end

    teardown do
      %w[APA_INVITATION_FROM_EMAIL APA_HOST POOL_HOST].each { |key| ENV.delete(key) }
      ENV.update(@original)
    end

    test 'reset email uses correct host and fragment in both formats' do
      [false, true].each do |pool|
        host = pool ? 'pool.example.test' : 'apa.example.test'
        runner = lambda do |_environment, *arguments|
          assert_not_includes arguments.join(' '), 'private-reset-token'
          payload = JSON.parse(File.read(arguments.last.delete_prefix('file://')))
          assert_equal ['reset@example.test'], payload.dig('Destination', 'ToAddresses')
          %w[Text Html].each do |format|
            body = payload.dig('Content', 'Simple', 'Body', format, 'Data')
            assert_includes body, "https://#{host}/reset-password#token=private-reset-token"
            assert_includes body, '30 minutes'
          end
          ['', '', Status.new(0)]
        end
        PasswordResetDelivery.call(user: @user, pool: pool, token: 'private-reset-token', runner: runner)
      end
    end

    test 'password change notification contains no reset token' do
      runner = lambda do |_environment, *arguments|
        payload = JSON.parse(File.read(arguments.last.delete_prefix('file://')))
        assert_equal 'Password updated', payload.dig('Content', 'Simple', 'Subject', 'Data')
        %w[Text Html].each do |format|
          body = payload.dig('Content', 'Simple', 'Body', format, 'Data')
          assert_includes body, 'https://apa.example.test/login'
          assert_not_includes body, '#token='
        end
        ['', '', Status.new(0)]
      end
      PasswordResetDelivery.call(user: @user, runner: runner)
    end
  end
end
