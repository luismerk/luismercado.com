require 'test_helper'
require 'minitest/mock'

class ApaApiBoundaryTest < ActionDispatch::IntegrationTest
  setup do
    @previous = %w[APA_MANUAL_SYNC_ENABLED APA_TEMPORARY_CONNECTION_ENABLED APA_TEMPORARY_ROSTER_ENABLED
                   POOL_PREVIEW_ENABLED POOL_HOST].to_h do |key|
      [key, ENV.fetch(key, nil)]
    end
    ENV['APA_MANUAL_SYNC_ENABLED'] = 'true'
    ENV['APA_TEMPORARY_CONNECTION_ENABLED'] = 'true'
    ENV['APA_TEMPORARY_ROSTER_ENABLED'] = 'true'
    ENV['POOL_PREVIEW_ENABLED'] = 'true'
    ENV['POOL_HOST'] = 'pool.localhost'
    @admin = Apa::User.create!(email_address: 'boundary-admin@example.test', password: 'example-passphrase',
                               role: :admin)
    @member = Apa::User.create!(email_address: 'boundary-member@example.test', password: 'example-passphrase')
    host! ENV.fetch('APA_HOST')
  end

  teardown do
    @previous.each { |key, value| ENV[key] = value }
  end

  def login(user)
    post '/login', params: { email_address: user.email_address, password: 'example-passphrase' },
                   headers: { 'REMOTE_ADDR' => "198.19.40.#{(user.id % 250) + 1}" }
    assert_response :see_other
  end

  test 'diagnostics require admin enabled sync and explicit JSON consent' do
    path = '/api/diagnostics'
    input = { confirmed: true, temporary_token: 'synthetic-token' }
    service = Object.new
    owner = @admin
    service.define_singleton_method(:diagnose) do |token:, owner:|
      raise 'Wrong authorization' unless token == 'synthetic-token'

      [{ status: 'complete', owner_id: owner.id }]
    end
    Apa::TemporaryConnection.stub(:new, service) do
      post path, params: input, as: :json
      assert_response :unauthorized
      login(@member)
      post path, params: input, as: :json
      assert_response :forbidden
      delete '/logout'
      login(owner)
      ENV['APA_MANUAL_SYNC_ENABLED'] = 'false'
      post path, params: input, as: :json
      assert_response :not_found
      ENV['APA_MANUAL_SYNC_ENABLED'] = 'true'
      post path, params: input
      assert_response :unsupported_media_type
      post path, params: input.merge(confirmed: false), as: :json
      assert_response :unprocessable_entity
      post path + '?extra=1', params: input, as: :json
      assert_response :unprocessable_entity
      post path, params: input, as: :json
      assert_response :success
      assert_equal [{ 'status' => 'complete', 'owner_id' => owner.id }], response.parsed_body.fetch('probes')
      assert_not_includes response.body, input[:temporary_token]
    end
  end

  test 'temporary connection translates provider failures and validates disconnect requests' do
    ENV['APA_MANUAL_SYNC_ENABLED'] = 'false'
    login(@admin)
    path = '/api/temporary-connection'
    post path, params: { confirmed: true }
    assert_response :unsupported_media_type
    cases = [
      [Apa::TemporaryConnection::InvalidToken, :unprocessable_entity, 'credential_invalid'],
      [Apa::TemporaryConnection::RejectedToken, :unprocessable_entity, 'credential_rejected'],
      [Apa::TemporaryConnection::Throttled, :too_many_requests, 'apa_throttled'],
      [Apa::TemporaryConnection::UnexpectedResponse, :bad_gateway, 'apa_unexpected_response'],
      [Apa::TemporaryConnection::Unavailable, :bad_gateway, 'apa_unavailable']
    ]
    cases.each do |error, status, code|
      service = Object.new
      service.define_singleton_method(:fetch_teams) { |**| raise error, 'Safe error' }
      Apa::TemporaryConnection.stub(:new, service) do
        post path, params: { confirmed: true, temporary_token: 'synthetic-token' }, as: :json
        assert_response status
        assert_equal code, response.parsed_body.fetch('code')
      end
    end
    post path + '/disconnect', params: { extra: true }, as: :json
    assert_response :unprocessable_entity
    post path + '/disconnect', params: { extra: true }
    assert_response :unsupported_media_type
  end

  test 'pool invitation delivery grants only practice access and handles failures' do
    host! 'pool.localhost'
    login(@admin)
    path = '/admin/practice-invitations'
    email = 'boundary-invite@example.test'
    Apa::InvitationDelivery.stub(:call, lambda { |**args|
      assert_equal :practice_only, args.fetch(:role)
      assert_equal true, args.fetch(:pool)
    }) do
      post path, params: { email_address: email, role: 'admin' }
      assert_redirected_to path
      assert Apa::Invitation.find_by!(email_address: email).practice_only?
      assert_no_difference('Apa::Invitation.count') do
        post path, params: { email_address: email }
        assert_redirected_to path
      end
    end
    post path, params: { email_address: 'invalid' }
    assert_response :unprocessable_entity
    Apa::InvitationDelivery.stub(:call, lambda { |**|
      raise Apa::InvitationDelivery::DeliveryError, 'private diagnostic'
    }) do
      post path, params: { email_address: 'boundary-failure@example.test' }
      assert_response :service_unavailable
      assert_not_includes response.body, 'private diagnostic'
    end
    assert_not Apa::Invitation.exists?(email_address: 'boundary-failure@example.test')
  end
end
