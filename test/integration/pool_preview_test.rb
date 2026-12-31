require 'test_helper'

class PoolPreviewTest < ActionDispatch::IntegrationTest
  test 'preview host is opt in and does not expose practice APIs' do
    previous = ENV.fetch('POOL_PREVIEW_ENABLED', nil)
    previous_host = ENV.fetch('POOL_HOST', nil)
    ENV['POOL_PREVIEW_ENABLED'] = 'true'
    ENV['POOL_HOST'] = 'pool.localhost'
    host! 'pool.localhost'
    get '/analytics'
    assert_redirected_to pool_login_path
    get '/login'
    assert_response :success
    assert_select 'form'
    assert_includes response.headers['Cache-Control'], 'no-store'
    get '/api/practice-matches'
    assert_response :unauthorized
  ensure
    ENV['POOL_PREVIEW_ENABLED'] = previous
    ENV['POOL_HOST'] = previous_host
  end
  test 'existing accounts sign in independently and logout revokes pool access' do
    previous = ENV.fetch('POOL_PREVIEW_ENABLED', nil)
    previous_host = ENV.fetch('POOL_HOST', nil)
    ENV['POOL_PREVIEW_ENABLED'] = 'true'
    ENV['POOL_HOST'] = 'pool.localhost'
    user = Apa::User.create!(email_address: 'pool-preview@example.test', password: 'example-passphrase')
    credentials = { email_address: user.email_address, password: 'example-passphrase' }
    host! 'pool.localhost'
    post '/login', params: credentials.merge(password: 'wrong')
    assert_response :unprocessable_entity
    post '/login', params: credentials
    assert_redirected_to pool_preview_path
    assert cookies[:pool_session].present?
    assert cookies[:apa_session].blank?
    get '/analytics'
    assert_response :success
    assert_select '#pool-root'
    get '/api/practice-matches'
    assert_response :success
    assert_equal [], response.parsed_body['matches']
    host! ENV.fetch('APA_HOST')
    get '/practice'
    assert_redirected_to '/login'
    post '/login', params: credentials
    assert_response :redirect
    host! 'pool.localhost'
    delete '/logout'
    assert_redirected_to pool_login_path
    get '/analytics'
    assert_redirected_to pool_login_path
    get '/api/practice-matches'
    assert_response :unauthorized
    host! ENV.fetch('APA_HOST')
    get '/practice'
    assert_response :success
  ensure
    ENV['POOL_PREVIEW_ENABLED'] = previous
    ENV['POOL_HOST'] = previous_host
  end
  test 'pool API shares own matches but denies access to another account' do
    previous = ENV.fetch('POOL_PREVIEW_ENABLED', nil)
    previous_host = ENV.fetch('POOL_HOST', nil)
    ENV['POOL_PREVIEW_ENABLED'] = 'true'
    ENV['POOL_HOST'] = 'pool.localhost'
    user = Apa::User.create!(email_address: 'pool-api@example.test', password: 'example-passphrase')
    other = Apa::User.create!(email_address: 'pool-other@example.test', password: 'example-passphrase')
    metadata = { opponent_name: 'Example opponent', played_on: '2026-12-19', player_race_to: nil,
                 opponent_race_to: nil }
    foreign_match = other.practice_matches.create!(metadata)
    host! 'pool.localhost'
    post '/login', params: { email_address: user.email_address, password: 'example-passphrase' },
                   headers: { 'REMOTE_ADDR' => '198.18.10.1' }
    assert_response :see_other
    get '/api/practice-matches'
    assert_response :success
    assert_empty response.parsed_body['matches']
    patch "/api/practice-matches/#{foreign_match.id}", params: { action: 'delete', revision: 0 }, as: :json
    assert_response :not_found
    assert Apa::PracticeMatch.exists?(foreign_match.id)
    post '/api/practice-matches', params: metadata, as: :json
    assert_response :created
    match = response.parsed_body.fetch('match')
    assert_equal user.id, Apa::PracticeMatch.find(match['id']).user_id
    host! ENV.fetch('APA_HOST')
    post '/login', params: { email_address: user.email_address, password: 'example-passphrase' },
                   headers: { 'REMOTE_ADDR' => '198.18.10.2' }
    assert_response :see_other
    get '/api/practice-matches'
    assert_response :success
    assert_equal([match['id']], response.parsed_body['matches'].map { |item| item['id'] })
  ensure
    ENV['POOL_PREVIEW_ENABLED'] = previous
    ENV['POOL_HOST'] = previous_host
  end
  test 'official comparison requires login and returns only owner eight ball statistics' do
    previous = ENV.fetch('POOL_PREVIEW_ENABLED', nil)
    previous_host = ENV.fetch('POOL_HOST', nil)
    ENV['POOL_PREVIEW_ENABLED'] = 'true'
    ENV['POOL_HOST'] = 'pool.localhost'
    host! 'pool.localhost'
    get '/api/official-comparison'
    assert_response :unauthorized
    user = Apa::User.create!(email_address: 'comparison@example.test', password: 'example-passphrase')
    other = Apa::User.create!(email_address: 'comparison-other@example.test', password: 'example-passphrase')
    now = Time.current
    stats = { 'synced_at' => now.iso8601,
              'players' => [{ 'name' => 'Example', 'matches_played' => nil, 'matches_won' => nil,
                              'skill_level' => 3 }] }
    other.create_league_snapshot!(synced_at: now,
                                  teams: [{ 'format' => 'EIGHT', 'name' => 'Private',
                                            'player_statistics' => stats }])
    post '/login', params: { email_address: user.email_address, password: 'example-passphrase' },
                   headers: { 'REMOTE_ADDR' => '198.18.30.1' }
    assert_response :see_other
    get '/api/official-comparison'
    assert_response :success
    assert_empty response.parsed_body.fetch('teams')
    user.create_league_snapshot!(synced_at: now, teams: [
                                   { 'format' => 'EIGHT', 'external_id' => '1', 'name' => 'Own',
                                     'player_statistics' => stats },
                                   { 'format' => 'NINE', 'name' => 'Nine', 'player_statistics' => stats },
                                   { 'format' => 'EIGHT', 'name' => 'No statistics' }
                                 ])
    get '/api/official-comparison'
    assert_response :success
    assert_includes response.headers['Cache-Control'], 'no-store'
    assert_equal [{ 'team_id' => '1', 'team_name' => 'Own', 'synced_at' => now.iso8601,
                    'players' => [{ 'name' => 'Example', 'matches_played' => nil, 'matches_won' => nil }] }], response.parsed_body.fetch('teams')
  ensure
    ENV['POOL_PREVIEW_ENABLED'] = previous
    ENV['POOL_HOST'] = previous_host
  end

  test 'pool activation accepts only practice invitations' do
    previous = ENV.fetch('POOL_PREVIEW_ENABLED', nil)
    previous_host = ENV.fetch('POOL_HOST', nil)
    ENV['POOL_PREVIEW_ENABLED'] = 'true'
    ENV['POOL_HOST'] = 'pool.localhost'
    host! 'pool.localhost'
    get '/activate'
    assert_response :success
    assert_select '#apa-invitation-token'
    assert_includes response.headers['Cache-Control'], 'no-store'
    %i[admin practice_only].each do |role|
      token = SecureRandom.urlsafe_base64(32)
      invitation = Apa::Invitation.create!(email_address: "pool-activate-#{role}@example.test", role: role,
                                           token_digest: Apa::Invitation.digest(token), expires_at: 1.hour.from_now, delivered_at: Time.current)
      post '/activate',
           params: { token: token, password: 'example-passphrase', password_confirmation: 'example-passphrase' }
      if role == :admin
        assert_response :unprocessable_entity
        assert_nil invitation.reload.accepted_at
      else
        assert_redirected_to pool_login_path
        assert Apa::User.find_by!(email_address: invitation.email_address).practice_only?
        assert invitation.reload.accepted_at?
      end
    end
  ensure
    ENV['POOL_PREVIEW_ENABLED'] = previous
    ENV['POOL_HOST'] = previous_host
  end
  test 'only administrators can manage pool invitations' do
    previous = ENV.fetch('POOL_PREVIEW_ENABLED', nil)
    previous_host = ENV.fetch('POOL_HOST', nil)
    ENV['POOL_PREVIEW_ENABLED'] = 'true'
    ENV['POOL_HOST'] = 'pool.localhost'
    host! 'pool.localhost'
    get '/admin/practice-invitations'
    assert_redirected_to pool_login_path
    %i[practice_only member admin].each_with_index do |role, index|
      user = Apa::User.create!(email_address: "pool-invite-#{role}@example.test", role: role,
                               password: 'example-passphrase')
      post '/login', params: { email_address: user.email_address, password: 'example-passphrase' },
                     headers: { 'REMOTE_ADDR' => "198.18.20.#{index + 1}" }
      assert_response :see_other
      get '/admin/practice-invitations'
      if role == :admin
        assert_response :success
        assert_select "form[action='/admin/practice-invitations']"
      else
        assert_response :forbidden
        post '/admin/practice-invitations', params: { email_address: 'blocked@example.test' }
        assert_response :forbidden
      end
      delete '/logout'
    end
    assert_not Apa::Invitation.exists?(email_address: 'blocked@example.test')
  ensure
    ENV['POOL_PREVIEW_ENABLED'] = previous
    ENV['POOL_HOST'] = previous_host
  end
end
