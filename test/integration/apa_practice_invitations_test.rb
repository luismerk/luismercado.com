require 'test_helper'
require 'minitest/mock'

class ApaPracticeInvitationsTest < ActionDispatch::IntegrationTest
  setup do
    @test_number = self.class.runnable_methods.sort.index(name) + 1
    @admin = Apa::User.create!(email_address: 'practice-admin@example.test', password: 'example-passphrase',
                               role: :admin)
    @member = Apa::User.create!(email_address: 'practice-member@example.test', password: 'example-passphrase')
    @practice = Apa::User.create!(email_address: 'practice-only@example.test', password: 'example-passphrase',
                                  role: :practice_only)
    host! ENV.fetch('APA_HOST')
    @path = '/admin/practice-invitations'
    @email = 'invited-practice@example.test'
  end

  test 'only administrators can issue practice invitations and activation grants only practice access' do
    get @path
    assert_redirected_to '/login'
    post @path, params: { email_address: @email }
    assert_redirected_to '/login'
    login(@member)
    get @path
    assert_response :forbidden
    post @path, params: { email_address: @email }
    assert_response :forbidden
    assert_not Apa::Invitation.exists?(email_address: @email)
    delete '/logout'

    login(@admin)
    get '/'
    assert_select '#apa-root[data-admin="true"]'
    get @path
    assert_response :success
    assert_includes response.headers['Cache-Control'], 'no-store'
    tokens = []
    delivery = lambda { |email:, token:, role:|
      assert_equal @email, email
      assert_equal :practice_only, role
      tokens << token
    }
    Apa::InvitationDelivery.stub(:call, delivery) do
      post @path, params: { email_address: @email.upcase, role: 'admin' }
      assert_redirected_to @path
    end
    token = tokens.fetch(0)
    invitation = Apa::Invitation.find_by!(email_address: @email)
    assert invitation.practice_only?
    assert_equal Apa::Invitation.digest(token), invitation.token_digest
    assert_not Apa::User.exists?(email_address: @email)
    get @path
    assert_select 'td', 'Pending'
    assert_not_includes response.body, token
    delete '/logout'

    post '/activate',
         params: { token: token, password: 'example-passphrase', password_confirmation: 'example-passphrase',
                   role: 'admin' }
    assert_redirected_to '/login'
    invited = Apa::User.find_by!(email_address: @email)
    assert invited.practice_only?
    assert_not invited.admin?
    assert invitation.reload.accepted_at?
    login(invited)
    assert_redirected_to '/practice'
    get '/practice'
    assert_response :success
    assert_select '#apa-root[data-practice-only="true"][data-admin="false"]'
  end

  test 'practice only accounts cannot use other pages or captain APIs' do
    login(@practice)
    assert_redirected_to '/practice'
    %w[/ /team /stats /history /matches /lineups /admin/practice-invitations].each do |path|
      get path
      assert_redirected_to '/practice'
    end
    %w[/api/me /api/teams /api/team-history /api/teams/1/statistics].each do |path|
      get path
      assert_response :forbidden
    end
    %w[/api/teams /api/team-history /api/roster/preview /api/roster/import-preview /api/connected-teams
       /api/connected-teams/roster /api/temporary-connection /api/temporary-connection/roster].each do |path|
      post path, params: {}, as: :json
      assert_response :forbidden
    end
    post @path, params: { email_address: @email }
    assert_redirected_to '/practice'
    assert_not Apa::Invitation.exists?(email_address: @email)
    get '/practice'
    assert_response :success
    delete '/logout'
    assert_redirected_to '/login'
    get '/api/practice-matches'
    assert_response :unauthorized
  end

  test "practice only users can score and update their own practice data but not another user's" do
    other_match = @admin.practice_matches.create!(opponent_name: 'Other player', played_on: Date.current)
    login(@practice)
    get '/api/practice-matches'
    assert_response :success
    assert_empty response.parsed_body['matches']
    patch '/api/practice-preference', params: { practice_display_name: 'Example player' }, as: :json
    assert_response :success
    post '/api/practice-matches',
         params: { player_name: 'Me', opponent_name: 'Example opponent', played_on: Date.current.iso8601, player_race_to: nil, opponent_race_to: nil }, as: :json
    assert_response :created
    match = response.parsed_body.fetch('match')
    patch "/api/practice-matches/#{match['id']}",
          params: { action: 'choose_breaker', revision: match['revision'], breaker: 'player' }, as: :json
    assert_response :success
    match = response.parsed_body.fetch('match')
    patch "/api/practice-matches/#{match['id']}", params: { action: 'start_game', revision: match['revision'] },
                                                  as: :json
    assert_response :success
    match = response.parsed_body.fetch('match')
    assert match['game_started']
    patch "/api/practice-matches/#{match['id']}",
          params: { action: 'win', revision: match['revision'], winner: 'player', finish_reason: 'eight_made' }, as: :json
    assert_response :success
    patch "/api/practice-matches/#{other_match.id}", params: { action: 'delete', revision: 0 }, as: :json
    assert_response :not_found
    get '/api/practice-matches'
    assert_equal([match['id']], response.parsed_body['matches'].map { |item| item['id'] })
    assert Apa::PracticeMatch.exists?(other_match.id)
  end

  test 'delivery failure is safe and public host cannot issue an invitation' do
    login(@admin)
    Apa::InvitationDelivery.stub(:call, lambda { |**|
      raise Apa::InvitationDelivery::DeliveryError, 'private diagnostic'
    }) do
      post @path, params: { email_address: @email }
      assert_response :service_unavailable
      assert_not_includes response.body, 'private diagnostic'
    end
    assert_not Apa::Invitation.exists?(email_address: @email)
    host! 'luismercado.com'
    post @path, params: { email_address: @email }
    assert_response :not_found
  end

  private

  def login(user)
    post '/login', params: { email_address: user.email_address, password: 'example-passphrase' },
                   headers: { 'REMOTE_ADDR' => "198.18.10.#{@test_number}" }
    assert_response :see_other
  end
end
