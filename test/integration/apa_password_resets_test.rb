require 'test_helper'

class ApaPasswordResetsTest < ActionDispatch::IntegrationTest
  include ActiveJob::TestHelper

  setup do
    host! ENV.fetch('APA_HOST', 'apa.localhost')
    @user = Apa::User.create!(email_address: 'reset-http@example.test', practice_display_name: 'Reset Test',
                              role: :admin, password: 'original-password')
  end

  test 'login links to reset request and reset forms are private' do
    get '/login'
    assert_select 'a[href="/forgot-password"]'
    get '/forgot-password'
    assert_response :success
    assert_includes response.headers['Cache-Control'], 'no-store'
    get '/reset-password'
    assert_response :success
    assert_select '#apa-password-reset-token'
    assert_equal 'same-origin', response.headers['Referrer-Policy']
  end

  test 'known and unknown addresses enqueue the same job and receive identical responses' do
    [@user.email_address, 'unknown@example.test'].each do |email|
      assert_enqueued_with(job: Apa::PasswordResetRequestJob, args: [email, false]) do
        post '/forgot-password', params: { email_address: email }
      end
      assert_redirected_to '/forgot-password'
      follow_redirect!
      assert_select '[role="status"]', 'If an eligible account exists, a reset link will be sent.'
    end
  end

  test 'invalid token cannot change password' do
    post '/reset-password', params: { token: 'invalid', password: 'replacement-password',
                                      password_confirmation: 'replacement-password' }
    assert_response :unprocessable_entity
    assert @user.reload.authenticate('original-password')
  end
  test 'pool reset forms and request use the pool account scope' do
    previous_preview = ENV['POOL_PREVIEW_ENABLED']
    ENV['POOL_PREVIEW_ENABLED'] = 'true'
    host! ENV.fetch('POOL_HOST', 'pool.localhost')
    get '/login'
    assert_select 'a[href="/forgot-password"]'
    get '/forgot-password'
    assert_response :success
    assert_includes response.headers['Cache-Control'], 'no-store'
    assert_enqueued_with(job: Apa::PasswordResetRequestJob, args: [@user.email_address, true]) do
      post '/forgot-password', params: { email_address: @user.email_address }
    end
    assert_redirected_to '/forgot-password'
    get '/reset-password'
    assert_response :success
    assert_select '#apa-password-reset-token'
  ensure
    ENV['POOL_PREVIEW_ENABLED'] = previous_preview
  end
end
