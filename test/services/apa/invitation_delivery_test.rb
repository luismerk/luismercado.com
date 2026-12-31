require 'test_helper'
require 'json'

module Apa
  class InvitationDeliveryTest < ActiveSupport::TestCase
    Status = Struct.new(:exitstatus) do
      def success? = exitstatus.zero?
    end

    setup do
      @original = ENV.to_h.slice('APA_INVITATION_FROM_EMAIL', 'APA_HOST', 'POOL_HOST')
      ENV['APA_INVITATION_FROM_EMAIL'] = 'sender@example.test'
      ENV['APA_HOST'] = 'apa.example.test'
      @token = 'private-fake-token'
    end

    teardown do
      %w[APA_INVITATION_FROM_EMAIL APA_HOST POOL_HOST].each { |key| ENV.delete(key) }
      ENV.update(@original)
    end

    test 'uses a private JSON file and removes it after sending' do
      path = nil
      runner = lambda do |environment, *arguments|
        assert_equal '2', environment.fetch('AWS_MAX_ATTEMPTS')
        assert_equal %w[aws sesv2 send-email], arguments.first(3)
        assert_not_includes arguments.join(' '), @token
        path = arguments.last.delete_prefix('file://')
        assert_equal 0o600, File.stat(path).mode & 0o777
        payload = JSON.parse(File.read(path))
        assert_equal ['captain@example.test'], payload.dig('Destination', 'ToAddresses')
        assert_includes payload.dig('Content', 'Simple', 'Body', 'Text', 'Data'), "#token=#{@token}"
        ['', '', Status.new(0)]
      end
      InvitationDelivery.call(email: 'captain@example.test', token: @token, runner: runner)
      assert_not File.exist?(path)
    end

    test 'practice invitation email does not imply administrator access' do
      runner = lambda do |_environment, *arguments|
        payload = JSON.parse(File.read(arguments.last.delete_prefix('file://')))
        assert_equal 'Activate your APA Practice account', payload.dig('Content', 'Simple', 'Subject', 'Data')
        body = payload.dig('Content', 'Simple', 'Body', 'Text', 'Data')
        assert_includes body, 'Practice Tracker'
        assert_includes body, "#token=#{@token}"
        assert_not_includes body, 'administrator'
        html = payload.dig('Content', 'Simple', 'Body', 'Html', 'Data')
        assert_includes html, 'APA Practice Tracker'
        assert_not_includes html, 'administrator'
        ['', '', Status.new(0)]
      end
      InvitationDelivery.call(email: 'practice@example.test', token: @token, role: :practice_only, runner: runner)
    end

    test 'Pool invitation uses Pool activation host and branding' do
      ENV['POOL_HOST'] = 'pool.example.test'
      runner = lambda do |_environment, *arguments|
        payload = JSON.parse(File.read(arguments.last.delete_prefix('file://')))
        assert_equal 'Activate your Pool Tracker account', payload.dig('Content', 'Simple', 'Subject', 'Data')
        body = payload.dig('Content', 'Simple', 'Body', 'Text', 'Data')
        assert_includes body, "https://pool.example.test/activate#token=#{@token}"
        assert_not_includes body, 'apa.example.test'
        html = payload.dig('Content', 'Simple', 'Body', 'Html', 'Data')
        assert_includes html, 'Activate my account'
        assert_includes html, 'Pool Tracker'
        assert_includes html, "href=\"https://pool.example.test/activate#token=#{@token}\""
        assert_includes html, '24 hours'
        assert_not_includes html, 'apa.example.test'
        ['', '', Status.new(0)]
      end
      InvitationDelivery.call(email: 'practice@example.test', token: @token, role: :practice_only, pool: true,
                              runner: runner)
      assert_raises(InvitationDelivery::DeliveryError) do
        InvitationDelivery.call(email: 'admin@example.test', token: @token, role: :admin, pool: true, runner: lambda { |*|
          flunk 'Must not send administrator invitation'
        })
      end
    end

    test 'reports an allowlisted SES error but never logs CLI output or a token' do
      path = nil
      runner = lambda do |_environment, *arguments|
        path = arguments.last.delete_prefix('file://')
        ['', "An error occurred (AccessDeniedException) when calling the SendEmail operation: #{@token}",
         Status.new(254)]
      end
      error = assert_raises(InvitationDelivery::DeliveryError) do
        InvitationDelivery.call(email: 'captain@example.test', token: @token, runner: runner)
      end
      assert_includes error.message, 'AccessDeniedException'
      assert_not_includes error.message, @token
      assert_not File.exist?(path)
    end

    test 'unknown CLI output is redacted entirely' do
      runner = ->(*) { ['', @token, Status.new(1)] }
      error = assert_raises(InvitationDelivery::DeliveryError) do
        InvitationDelivery.call(email: 'captain@example.test', token: @token, runner: runner)
      end
      assert_equal 'SES invitation delivery failed (unclassified CLI failure, exit 1)', error.message
    end
  end
end
